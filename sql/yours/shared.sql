-- Asks: Who's on both our shelves? People credited on at least one of your albums and at least one of mine.
-- How: Both shelves become sets of albums (master IDs, or the release itself when there's no master). The edges table
--   links people to albums, so one pass over it for both sets, grouped by person, with groupUniqArrayIf splitting each
--   person's albums into yours and mine. HAVING keeps people with some of each, and a map of album names turns the IDs
--   back into titles.
-- Try: LIMIT 15 => LIMIT 100 | More of the people we share, not just the top 15.
WITH
yours AS (SELECT arrayJoin({shelf:Array(UInt32)}) AS release_id),
albums AS
(
    SELECT if(master_id != 0, master_id, 1000000000 + release_id) AS work,
           release_id IN (SELECT release_id FROM yours) AS is_yours,
           any(concat(artist_names[1], ' · ', title)) AS name
    FROM discogs.releases
    WHERE release_id IN (SELECT release_id FROM yours) OR release_id IN (SELECT release_id FROM discogs.shelf)
    GROUP BY work, is_yours
),
names AS (SELECT mapFromArrays(groupArray(work), groupArray(name)) AS m FROM albums)
SELECT artist_id, person, on_yours, on_mine, your_albums, my_albums, works_overall FROM
(
    SELECT artist_id, any(artist_name) AS person,
           groupUniqArrayIf(work, work IN (SELECT work FROM albums WHERE is_yours)) AS yours_ids,
           groupUniqArrayIf(work, work IN (SELECT work FROM albums WHERE NOT is_yours)) AS mine_ids,
           length(yours_ids) AS on_yours, length(mine_ids) AS on_mine,
           arrayMap(w -> (SELECT m FROM names)[w], yours_ids) AS your_albums,
           arrayMap(w -> (SELECT m FROM names)[w], mine_ids) AS my_albums,
           any(person_works) AS works_overall
    FROM discogs.edges
    WHERE work IN (SELECT work FROM albums)
      AND artist_id NOT IN (194, 355, 151641, 118760, 320156, 967691)
    GROUP BY artist_id
    HAVING on_yours > 0 AND on_mine > 0
)
ORDER BY on_yours + on_mine DESC, works_overall
LIMIT 15
