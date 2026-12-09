-- Asks: How big is your shelf next to Discogs? Records, the people credited on them, every pressing of the same albums,
--   and how many of those albums and people are also on my shelf.
-- How: The release IDs from your export arrive as one parameter, {shelf:Array(UInt32)}, and arrayJoin turns them into
--   rows. From there it's the same five scalar subqueries as A1 on the main page: release and credit counts from table
--   metadata, uniqExact over the edges table for people, and an IN filter on master_id for every pressing.
WITH
yours AS (SELECT arrayJoin({shelf:Array(UInt32)}) AS release_id),
works AS
(
    SELECT if(master_id != 0, master_id, 1000000000 + release_id) AS work, release_id, master_id, year
    FROM discogs.releases WHERE release_id IN (SELECT release_id FROM yours)
),
mine AS
(
    SELECT if(master_id != 0, master_id, 1000000000 + release_id) AS work
    FROM discogs.releases WHERE release_id IN (SELECT release_id FROM discogs.shelf)
)
SELECT
    (SELECT uniqExact(release_id) FROM yours) AS records,
    (SELECT count() FROM works) AS found,
    (SELECT count() FROM discogs.releases) AS releases,
    (SELECT count() FROM discogs.credits) AS credits,
    (SELECT uniqExact(artist_id) FROM discogs.edges WHERE work IN (SELECT work FROM works)) AS people,
    (SELECT uniqExact(release_id) FROM discogs.releases WHERE master_id IN (SELECT master_id FROM works WHERE master_id != 0)) AS versions_of_these_albums,
    (SELECT uniqExact(work) FROM works WHERE work IN (SELECT work FROM mine)) AS albums_we_share,
    (SELECT uniqExact(artist_id) FROM discogs.edges WHERE work IN (SELECT work FROM works) AND artist_id NOT IN (194, 355, 151641, 118760, 320156, 967691)
        AND artist_id IN (SELECT artist_id FROM discogs.edges WHERE work IN (SELECT work FROM mine))) AS people_we_share,
    (SELECT minIf(year, year > 0) FROM works) AS first_year,
    (SELECT max(year) FROM works) AS last_year
