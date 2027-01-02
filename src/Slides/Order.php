<?php

declare(strict_types=1);

namespace Debrief\Slides;

/** The place of every slide in the console, also of those that are off. */
final class Order
{
    /** The order of a new installation. */
    public const STANDARD = [
        'welcome', 'flights', 'distance', 'passengers', 'cargo', 'airports', 'map', 'guess', 'aircraft', 'activities', 'participation',
        'month', 'records', 'longest', 'landing', 'airline', 'title', 'networks', 'badges', 'thanks', 'summary',
    ];

    /**
     * "slides" alone decides what pilots see. The saved order is only used for the place of slides that are off.
     *
     * @param list<string> $active the "slides" setting
     * @param list<string> $saved the "slide_order" setting, which may be empty or out of date
     * @param list<string> $known every slide there is
     * @return list<string>
     */
    public static function complete(array $active, array $saved, array $known): array
    {
        $rows = array_values(array_intersect($active, $known));
        // A slide that is newer than the saved order goes after its usual neighbour.
        $reference = self::insert(array_values(array_unique($saved)), array_values(array_unique([...self::STANDARD, ...$known])));
        return self::insert($rows, array_values(array_intersect($reference, $known)));
    }

    /**
     * Adds what is missing, each after the nearest entry that comes before it in the reference.
     *
     * @param list<string> $rows
     * @param list<string> $reference
     * @return list<string>
     */
    private static function insert(array $rows, array $reference): array
    {
        foreach ($reference as $i => $id) {
            if (in_array($id, $rows, true)) {
                continue;
            }
            $at = 0;
            for ($j = $i - 1; $j >= 0; $j--) {
                $found = array_search($reference[$j], $rows, true);
                if ($found !== false) {
                    $at = $found + 1;
                    break;
                }
            }
            array_splice($rows, $at, 0, [$id]);
        }
        return $rows;
    }
}
