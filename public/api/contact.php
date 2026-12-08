<?php
/**
 * Contact form endpoint for pegpeg.net. Receives the POST from the contact page, which it redirects
 * to the localized "sent" or "not sent" page, or from the home page's "@" form (Accept: application/json),
 * which gets {"ok": true|false}. Messages go out through Postmark's API.
 *
 * Configuration comes from the server environment only; nothing secret lives in this repo:
 *   POSTMARK_TOKEN  Postmark server API token (required)
 *   CONTACT_TO      address that receives the messages (required)
 *   CONTACT_FROM    sender address, verified in Postmark (optional, defaults to CONTACT_TO)
 *
 * Spam protection without third-party scripts: a hidden "website" field that people leave
 * empty, and a minimum time between page load and submit. Bots get the "sent" page so they
 * learn nothing.
 */
declare(strict_types=1);

const RESULT_PAGES = [
    'es' => ['/es/enviado/', '/es/noenviado/'],
    'en' => ['/en/sent/', '/en/not-sent/'],
    'ca' => ['/ca/enviat/', '/ca/no-enviat/'],
];

function finish(string $locale, bool $ok): never
{
    if (str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json')) {
        header('Content-Type: application/json');
        header('Cache-Control: no-store');
        echo json_encode(['ok' => $ok]);
        exit;
    }
    header('Location: ' . RESULT_PAGES[$locale][$ok ? 0 : 1], true, 303);
    exit;
}

/** Sends a plain-text email through Postmark; true once Postmark has accepted it. */
function postmark(string $token, array $email): bool
{
    $context = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Accept: application/json\r\nContent-Type: application/json\r\nX-Postmark-Server-Token: $token\r\n",
        'content' => json_encode($email),
        'timeout' => 10,
        'ignore_errors' => true, // read Postmark's error body instead of failing on 4xx
    ]]);
    $response = @file_get_contents('https://api.postmarkapp.com/email', false, $context);
    if ($response === false) return false;
    $result = json_decode($response, true);
    if (($result['ErrorCode'] ?? -1) !== 0) {
        error_log('contact.php: Postmark ' . ($result['ErrorCode'] ?? '?') . ' ' . ($result['Message'] ?? $response));
        return false;
    }
    return true;
}

function field(string $name, int $max): string
{
    $value = $_POST[$name] ?? '';
    if (!is_string($value)) return '';
    $value = trim($value);
    // Up to $max characters of valid UTF-8 (PCRE, since the server's PHP has no mbstring).
    return preg_match('/\A.{0,' . $max . '}\z/su', $value) === 1 ? $value : '';
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    exit;
}

$locale = field('locale', 2);
if (!isset(RESULT_PAGES[$locale])) $locale = 'es';

// Bots: filled the trap field, or submitted within 3 seconds of loading the page.
$started = (int) field('t', 12);
if (field('website', 500) !== '' || ($started > 0 && time() - $started < 3)) finish($locale, true);

$name = field('name', 200);
$email = field('email', 254);
$message = field('message', 5000);

$valid = $name !== '' && $message !== ''
    && filter_var($email, FILTER_VALIDATE_EMAIL) !== false
    && !preg_match('/[\r\n]/', $name . $email); // no header injection
$token = getenv('POSTMARK_TOKEN') ?: '';
$to = getenv('CONTACT_TO') ?: '';
$from = getenv('CONTACT_FROM') ?: $to;
if (!$valid || $token === '' || $to === '') finish($locale, false);

finish($locale, postmark($token, [
    'From' => "PegPeg web <$from>",
    'To' => $to,
    'ReplyTo' => $email,
    'Subject' => "Contacto web: $name",
    'TextBody' => "Nombre: $name\nEmail: $email\nIdioma: $locale\n\n$message\n",
    'MessageStream' => 'outbound',
]));
