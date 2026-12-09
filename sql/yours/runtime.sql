-- Asks: How long does your shelf take to play? Each record's running time, from its own track list, or the median of
--   fully timed pressings of the same album when its own is incomplete.
-- How: release_tracks is sorted by release_id, so an IN filter on every pressing of your albums skips most of the
--   table, and it gets read once. parent_idx = -1 leaves out sub-tracks, sum(seconds) adds up each pressing, and HAVING
--   min(seconds) > 0 keeps only fully timed ones. Grouping those by album gives quantileExact(0.5), the median used as a
--   fallback, and mapFromArrays, a map from each pressing to its own total.
-- Try: ORDER BY seconds DESC => ORDER BY seconds DESC LIMIT 5 | Only the five longest records.
WITH
yours AS (SELECT arrayJoin({shelf:Array(UInt32)}) AS release_id),
-- The export's own artist and title aren't sent, so they come from Discogs, and the disc count from the vinyl format's qty
discs AS (SELECT release_id, greatest(1, sum(toUInt32OrZero(qty))) AS discs FROM discogs.release_formats WHERE name = 'Vinyl' AND release_id IN (SELECT release_id FROM yours) GROUP BY release_id),
shelf AS (SELECT r.release_id, r.master_id, trim(r.title) AS title, r.artist_names[1] AS artist, ifNull(d.discs, 1) AS discs FROM discogs.releases AS r LEFT JOIN discs AS d ON d.release_id = r.release_id WHERE r.release_id IN (SELECT release_id FROM yours) SETTINGS join_use_nulls = 1),
-- Every pressing of your albums, plus your own pressings, with the album each belongs to
pressings AS (SELECT release_id, master_id FROM discogs.releases WHERE master_id IN (SELECT master_id FROM shelf WHERE master_id != 0) OR release_id IN (SELECT release_id FROM yours)),
-- One pass over release_tracks: each fully timed pressing's total, grouped by album into the album's median and a map
-- from pressing to total, so a record can use its own timing or fall back to its album's
album AS
(
    SELECT p.master_id AS master_id, quantileExact(0.5)(t.total_s) AS median_s, mapFromArrays(groupArray(t.release_id), groupArray(t.total_s)) AS totals
    FROM
    (
        SELECT release_id, sum(seconds) AS total_s
        FROM discogs.release_tracks
        WHERE parent_idx = -1 AND release_id IN (SELECT release_id FROM pressings)
        GROUP BY release_id
        HAVING min(seconds) > 0
    ) AS t
    JOIN pressings AS p ON p.release_id = t.release_id
    GROUP BY p.master_id
)
SELECT s.release_id AS release_id, s.artist AS artist, s.title AS title,
       s.discs AS discs,
       if(a.totals[s.release_id] > 0, a.totals[s.release_id], if(s.master_id != 0, a.median_s, 0)) AS seconds,
       a.totals[s.release_id] > 0 AS own_timing
FROM shelf AS s
LEFT JOIN album AS a ON a.master_id = s.master_id
ORDER BY seconds DESC
