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
    case Badges;
    case AirportNames;
    case AircraftNames;
}
