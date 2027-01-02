<?php

declare(strict_types=1);

namespace Debrief\Check;

/**
 * The names of fields that may be in a report of the API check. An answer could also use a name or an
 * ID of somebody as the name of a field, and nobody can tell them apart. So only names that we know
 * from the documentation of vAMSYS, or from an earlier live check, are ever written down.
 */
final class Fields
{
    public const KNOWN = [
        'abbreviation', 'acars_software', 'accepted', 'acdata', 'achieved_at', 'activity_complete', 'activity_id', 'activity_type', 'activity_whitelist', 'addedfuel', 'addedfuel_units',
        'aircraft_id', 'airline_id', 'airport_briefing_url', 'airport_id', 'allow_repeat_participation', 'altitude', 'altn_1_id', 'altn_2_id', 'altn_3_id', 'altn_4_id', 'altnsadv_cig',
        'altnsadv_exclude', 'altnsadv_radius', 'altnsadv_rwy', 'altnsadv_tsfgfz', 'apoc_id', 'arrival', 'arrival_airport_id', 'arrival_airport_ids', 'arrival_id', 'arrival_time', 'atcfuel',
        'atcfuel_units', 'attrs', 'avatar', 'averageLandingG', 'averageLandingRate', 'award_per_leg', 'badge_id', 'bagwgt', 'banned', 'base', 'block_time', 'bonus', 'booking_id', 'briefing',
        'callsign', 'callsign_ids', 'cargo', 'cat', 'category', 'ceiling', 'climb', 'code', 'completed', 'completion_badge_id', 'completion_count', 'completion_points', 'container_ids',
        'container_units', 'content', 'contpct', 'contribution_data', 'cost_index', 'count_type', 'country', 'created_at', 'credits', 'criteria', 'cruisemode', 'cruisesub', 'current',
        'current_progress', 'data', 'deleted_at', 'deletions', 'departure', 'departure_airport_id', 'departure_airport_ids', 'departure_id', 'departure_time', 'descent', 'description',
        'detail_url', 'details', 'discord', 'discord_id', 'dispatch', 'distance', 'distanceFlown', 'earned_at', 'email', 'end', 'engines', 'equip', 'estimated_arrival_time', 'etopsruleselector',
        'etopsthreshold', 'extrarmk', 'filters', 'fin_number', 'first_name', 'fleet_id', 'fleet_ids', 'flightTime', 'flight_number', 'flight_time', 'formatted', 'from', 'frozen', 'fuel',
        'fuelUsed', 'fuel_used', 'fuelfactor', 'generatedAt', 'groups', 'hexcode', 'hide_in_phoenix', 'holiday_allowance', 'honorary_rank', 'hub_id', 'iata', 'icao', 'id', 'image',
        'image_attribution', 'image_dark', 'image_linkback', 'image_url', 'information', 'internal_remarks', 'invalidated', 'is_achieved', 'iso2', 'ivao_id', 'join_date', 'landing_rate',
        'last_name', 'latitude', 'leg_status', 'legs', 'level', 'loadfactor_ids', 'location_id', 'longitude', 'manual', 'marks', 'max', 'max_cargo', 'max_count', 'max_fpm', 'max_g', 'max_nm',
        'max_pax', 'maxfuel', 'melfuel', 'melfuel_units', 'min', 'min_fpm', 'min_g', 'min_nm', 'minfob', 'minfob_units', 'minfod', 'minfod_units', 'mlw', 'mtow', 'multiplier', 'mzfw', 'name',
        'need_reply', 'network', 'networks', 'oew', 'operator', 'parameter_ids', 'participant_count', 'participation_badge_id', 'participation_points_per_pirep', 'passengers', 'paxwgt', 'pbn',
        'per', 'period', 'pilot', 'pilot_id', 'pilots', 'pirep_id', 'pireps', 'planformat', 'points', 'points_as_percentage', 'poscon_id', 'prefer_honorary_rank', 'preferred_alternates',
        'prefix_ids', 'progress_percentage', 'rank', 'rank_id', 'rank_ids', 'registration', 'registration_count', 'registration_end', 'registration_required', 'registration_start',
        'registrations', 'regular', 'rejected', 'replicate_interval', 'replicates', 'required', 'restrictions', 'resvrule', 'rewards', 'route_id', 'routes', 'sboptions', 'score',
        'scoring_group_id', 'seconds', 'selcal', 'show_abbreviation', 'show_from', 'sidebar_content', 'sidebar_title', 'simbrief_aircraft_profiles', 'simbrief_overrides', 'slots', 'social',
        'start', 'status', 'subtype', 'suitable_alternate', 'tags', 'tankering', 'tankering_units', 'target', 'taxi_in_minutes', 'taxi_out_minutes', 'teams', 'text', 'tier_multipliers',
        'tiers_enabled', 'time_award_scale', 'time_leeway', 'timestamp', 'to', 'toaltn_id', 'total', 'transponder', 'transport', 'twitch_username', 'type', 'types', 'under_activity_grace',
        'unit', 'updated_at', 'use_imperial_units', 'user_route', 'username', 'valid_to', 'vatsim_id', 'weight_unit', 'winner_bonus_multiplier', 'winning_team', 'wxxfuel', 'wxxfuel_units',
        'youtube_username',
    ];
}
