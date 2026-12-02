-- Optional: service areas for Bengaluru. Run after the migration if you operate there,
-- or add your own areas in Ops → Settings → Service areas. Safe to run more than once.
insert into public.areas (id, name, short, lat, lon, status) values
  ('hsr',          'HSR Layout',      'HSR',          12.9116, 77.6474, 'live'),
  ('harlur',       'Harlur',          'Harlur',       12.9046, 77.6640, 'live'),
  ('sarjapur',     'Sarjapur Road',   'Sarjapur',     12.9010, 77.6950, 'live'),
  ('bommanahalli', 'Bommanahalli',    'Bommanahalli', 12.9030, 77.6240, 'live'),
  ('bellandur',    'Bellandur',       'Bellandur',    12.9260, 77.6762, 'live'),
  ('koramangala',  'Koramangala',     'Koramangala',  12.9352, 77.6245, 'next'),
  ('btm',          'BTM Layout',      'BTM',          12.9166, 77.6101, 'next'),
  ('ecity',        'Electronic City', 'E-City',       12.8452, 77.6602, 'next'),
  ('marathahalli', 'Marathahalli',    'Marathahalli', 12.9569, 77.7011, 'next'),
  ('whitefield',   'Whitefield',      'Whitefield',   12.9698, 77.7500, 'next'),
  ('indiranagar',  'Indiranagar',     'Indiranagar',  12.9784, 77.6408, 'next'),
  ('jayanagar',    'Jayanagar',       'Jayanagar',    12.9250, 77.5938, 'next'),
  ('hebbal',       'Hebbal',          'Hebbal',       13.0358, 77.5970, 'next'),
  ('mysore',       'Mysore Road',     'Mysore Rd',    12.9467, 77.5300, 'next')
on conflict (id) do nothing;
