<?php

declare(strict_types=1);

namespace Debrief\Slides;

/** Data a slide can ask for. Decides the vAMSYS permissions, the consent text and the number of requests. */
enum Need
{
    case FirstName;
    case Pireps;
    case Bookings;
    case Activities;
    /** Every kind of activity: registrations, personal rosters, and progress where the flights don't say enough. */
    case Participation;
    case Badges;
    case AirportNames;
    case AircraftNames;
    /** The airline's totals. They are loaded by staff and not during a visit, but the pilot is compared with them. */
    case AirlineTotals;
}
