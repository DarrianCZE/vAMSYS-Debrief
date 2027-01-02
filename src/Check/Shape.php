<?php

declare(strict_types=1);

namespace Debrief\Check;

/**
 * What an answer looks like: the names of its fields and how often each has which type. Never a
 * value or a name we don't know, because answers can be about a pilot, and the report goes to other people.
 */
final class Shape
{
    private const DEEPEST = 5;
    private const UNKNOWN = '(unknown name)';
    private const TIME = '/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:?\d\d)$/D';
    /** These say nothing new: a small sample has them now and then. */
    private const USUAL = ['missing' => 1, 'null' => 1, 'empty' => 1];

    /**
     * @param list<mixed> $entries
     * @return array<string, array<string, int>> by field such as "legs[].from": how many entries have which type
     */
    public static function of(array $entries): array
    {
        $shape = [];
        self::walk(array_values(array_filter($entries, 'is_array')), '', 1, $shape);
        return $shape;
    }

    /**
     * @param list<array<mixed>> $entries
     * @param array<string, array<string, int>> $shape
     */
    private static function walk(array $entries, string $prefix, int $depth, array &$shape): void
    {
        $fields = [];
        foreach ($entries as $entry) {
            foreach ($entry as $name => $value) {
                $fields[self::name($name)][] = $value;
            }
        }
        foreach ($fields as $name => $values) {
            $types = array_count_values(array_map(self::type(...), $values));
            if (count($values) < count($entries)) {
                $types['missing'] = count($entries) - count($values);
            }
            ksort($types);
            $shape["$prefix$name"] = $types;
            if ($depth === self::DEEPEST) {
                continue;
            }
            $arrays = array_filter($values, 'is_array');
            self::walk(array_values(array_filter($arrays, static fn (array $v): bool => !array_is_list($v))), "$prefix$name.", $depth + 1, $shape);
            $inside = array_merge([], ...array_values(array_filter($arrays, 'array_is_list')));
            self::walk(array_values(array_filter($inside, 'is_array')), "$prefix{$name}[].", $depth + 1, $shape);
            $plain = array_count_values(array_map(self::type(...), array_filter($inside, static fn (mixed $v): bool => !is_array($v))));
            if ($plain !== []) {
                ksort($plain);
                $shape["$prefix{$name}[]"] = $plain;
            }
        }
    }

    /** A number as a name is an ID, which changes all the time. All names we don't know are counted together. */
    private static function name(int|string $name): string
    {
        return is_int($name) || $name === '*' ? '*' : (in_array($name, Fields::KNOWN, true) ? $name : self::UNKNOWN);
    }

    /** The same for a field such as "legs[].from". */
    public static function safe(string $field): string
    {
        return implode('.', array_map(static fn (string $part): string => str_ends_with($part, '[]') ? self::name(substr($part, 0, -2)) . '[]' : self::name($part), explode('.', $field)));
    }

    /**
     * Versions before 0.13.2 saved all names.
     *
     * @param array<string, array<string, int>> $shape
     * @return array<string, array<string, int>>
     */
    public static function clean(array $shape): array
    {
        $clean = [];
        foreach ($shape as $field => $types) {
            $clean[self::safe((string) $field)] = ($clean[self::safe((string) $field)] ?? []) + $types;
        }
        return $clean;
    }

    private static function type(mixed $value): string
    {
        return match (true) {
            $value === null => 'null',
            is_bool($value) => 'bool',
            is_int($value) => 'int',
            is_float($value) => 'num',
            is_array($value) => array_is_list($value) ? 'list' : 'object',
            $value === '' => 'empty',
            default => preg_match(self::TIME, $value) === 1 ? 'time' : 'text',
        };
    }

    /**
     * @param array<string, array<string, int>> $shape
     * @param array<string, string> $needs field => the types Debrief can use, such as "int null"
     * @return list<string>
     */
    public static function problems(array $shape, array $needs): array
    {
        $problems = [];
        foreach ($shape === [] ? [] : $needs as $field => $types) {
            $seen = $shape[$field] ?? null;
            if ($seen === null) {
                $problems[] = "\"$field\" is missing.";
                continue;
            }
            $allowed = explode(' ', $types);
            $fine = array_flip([...$allowed, 'missing', ...(in_array('num', $allowed, true) ? ['int'] : []), ...(in_array('text', $allowed, true) ? ['empty'] : [])]);
            if (isset($seen['missing'])) {
                $problems[] = "\"$field\" is missing in $seen[missing] of " . array_sum($seen) . ' entries.';
            }
            foreach (array_keys(array_diff_key($seen, $fine)) as $type) {
                $problems[] = "\"$field\" is now $type, and Debrief needs " . implode(' or ', $allowed) . '.';
            }
        }
        return $problems;
    }

    /**
     * @param array<string, array<string, int>> $old
     * @param array<string, array<string, int>> $new
     * @return list<string>
     */
    public static function changes(array $old, array $new): array
    {
        if ($old === [] || $new === []) {
            return [];
        }
        // Inside something that was empty last time, everything would look new.
        $known = static function (array $shape, string $field): bool {
            $end = strrpos($field, '.');
            return !str_ends_with($field, '[]') && ($end === false || array_filter(array_keys($shape), static fn (string $f): bool => str_starts_with($f, substr($field, 0, $end + 1))) !== []);
        };
        $changes = [];
        foreach ($new as $field => $types) {
            $types = array_keys(array_diff_key($types, ['missing' => 1]));
            if (!isset($old[$field])) {
                if ($known($old, $field)) {
                    $changes[] = "\"$field\" is new (" . implode(', ', $types) . ').';
                }
                continue;
            }
            $before = $old[$field] + (isset($old[$field]['num']) || isset($old[$field]['int']) ? ['int' => 1, 'num' => 1] : []);
            // A field that was always empty shows its type for the first time.
            if (array_diff_key($before, self::USUAL) !== []) {
                foreach (array_diff($types, array_keys($before + self::USUAL)) as $type) {
                    $changes[] = "\"$field\" can now be $type.";
                }
            }
        }
        foreach (array_keys(array_diff_key($old, $new)) as $field) {
            if ($known($new, $field)) {
                $changes[] = "\"$field\" is gone.";
            }
        }
        return $changes;
    }

    /**
     * What to remember for the next check: the types without their numbers, together with those seen before.
     *
     * @param array<string, array<string, int>> $old
     * @param array<string, array<string, int>> $new
     * @return array<string, array<string, int>>
     */
    public static function remember(array $old, array $new): array
    {
        $all = [];
        foreach ($new === [] ? $old : $new as $field => $types) {
            $all[$field] = array_fill_keys(array_keys(array_diff_key($types + ($old[$field] ?? []), ['missing' => 1])), 1);
        }
        return $all;
    }

    /** @param array<string, array<string, int>> $shape @return list<string> lines such as "start: time 9, null 1" */
    public static function describe(array $shape): array
    {
        return array_map(static fn (string $field, array $types): string => "$field: " . implode(', ', array_map(static fn (string $type, int $count): string => "$type $count", array_keys($types), $types)), array_keys($shape), $shape);
    }
}
