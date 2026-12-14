-- Optional: fill next week's timetable with Luna Yoga's classes.
-- Paste into Supabase > SQL Editor and click Run.
-- Times are in the studio's time zone: change 'Europe/London' below to yours
-- (for example 'Europe/Madrid' or 'America/New_York').
with studio as (select 'Europe/London'::text as tz)
insert into public.classes (title, teacher, level, starts_at, capacity)
select t.title, t.teacher, t.level,
       (date_trunc('week', now() at time zone studio.tz) + interval '7 days'
         + (t.day_offset || ' days')::interval + t.at::time) at time zone studio.tz,
       12
from studio, (values
  (0, '07:00', 'Sunrise Flow', 'Maya', 'All levels'),
  (0, '18:30', 'Gentle Flow', 'Daniel', 'Beginners'),
  (1, '12:15', 'Lunch Break Stretch', 'Sofia', 'All levels'),
  (1, '19:00', 'Vinyasa', 'Maya', 'Intermediate'),
  (2, '07:00', 'Sunrise Flow', 'Maya', 'All levels'),
  (2, '20:00', 'Yin & Moon', 'Sofia', 'All levels'),
  (3, '18:30', 'Gentle Flow', 'Daniel', 'Beginners'),
  (3, '19:45', 'Strong Vinyasa', 'Daniel', 'Advanced'),
  (4, '12:15', 'Lunch Break Stretch', 'Sofia', 'All levels'),
  (5, '09:30', 'Weekend Flow', 'Maya', 'All levels'),
  (5, '11:00', 'Yoga for Beginners', 'Daniel', 'Beginners'),
  (6, '18:00', 'Yin & Moon', 'Sofia', 'All levels')
) as t(day_offset, at, title, teacher, level);
