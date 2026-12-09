-- Asks: Which genres does your shelf have more of than vinyl in general?
-- How: Two passes over the releases table. One reads your releases by primary key, the other takes every vinyl release since
--   2015, and in both arrayJoin turns each release's genre array into one row per genre. Each count is divided by its own
--   total, and a LEFT JOIN lines the two shares up by genre. Only the formats, year, and genres columns get read.
-- Try: year >= 2015 => year BETWEEN 1970 AND 1979 | Your shelf against 1970s vinyl.
WITH
yours AS (SELECT arrayJoin({shelf:Array(UInt32)}) AS release_id),
shelf AS
(
    SELECT arrayJoin(r.genres) AS genre, count() / (SELECT uniqExact(release_id) FROM yours) AS shelf_share
    FROM discogs.releases AS r WHERE r.release_id IN (SELECT release_id FROM yours)
    GROUP BY genre
),
discogs AS
(
    SELECT arrayJoin(genres) AS genre, count() / (SELECT count() FROM discogs.releases WHERE has(formats, 'Vinyl') AND year >= 2015) AS discogs_share
    FROM discogs.releases
    WHERE has(formats, 'Vinyl') AND year >= 2015
    GROUP BY genre
)
SELECT d.genre AS genre, round(ifNull(s.shelf_share, 0), 3) AS shelf_share, round(d.discogs_share, 3) AS discogs_share
FROM discogs AS d LEFT JOIN shelf AS s ON s.genre = d.genre
ORDER BY d.discogs_share DESC
SETTINGS join_use_nulls = 1
