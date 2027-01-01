<?php

declare(strict_types=1);

namespace Debrief\Web;

/** What every address in api/ has in common: who may ask, how large a question may be, and how the answer looks. */
final class Api
{
    /**
     * @param string $origin the only page that may ask
     * @return array<string, mixed> the JSON that was sent
     */
    public static function question(string $origin, int $bytes = 65536): array
    {
        Page::headers();
        header('Content-Type: application/json; charset=utf-8');
        set_exception_handler(static function (\Throwable $problem): void {
            // For the host's log. Never with values: they could come from a login.
            error_log('Debrief: ' . $problem::class . ' in ' . basename($problem->getFile()) . ':' . $problem->getLine());
            http_response_code(500);
            echo Page::json(['error' => 'error']);
        });
        $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin';
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
            self::refuse(405);
        }
        if ($origin === '' || !hash_equals($origin, (string) ($_SERVER['HTTP_ORIGIN'] ?? '')) || $site !== 'same-origin') {
            self::refuse(403);
        }
        if (!str_starts_with((string) ($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) {
            self::refuse(415);
        }
        $body = (string) file_get_contents('php://input', length: $bytes + 1);
        $data = strlen($body) > $bytes ? null : json_decode($body, true, 16);
        if (!is_array($data) || array_is_list($data)) {
            self::refuse(strlen($body) > $bytes ? 413 : 400);
        }
        return $data;
    }

    /** @param array<string, mixed> $answer */
    public static function answer(array $answer): never
    {
        echo Page::json($answer === [] ? new \stdClass() : $answer);
        exit;
    }

    public static function refuse(int $status, string $error = 'refused'): never
    {
        http_response_code($status);
        echo Page::json(['error' => $error]);
        exit;
    }

    /** Some hosts don't allow PHP to change this. Then it has to work with what there is. */
    public static function allowTime(int $seconds): void
    {
        if (function_exists('set_time_limit')) {
            @set_time_limit($seconds);
        }
    }

    /** A text of the expected form, or the request is refused. */
    public static function text(mixed $value, string $pattern): string
    {
        return is_string($value) && preg_match($pattern, $value) ? $value : self::refuse(400);
    }
}
