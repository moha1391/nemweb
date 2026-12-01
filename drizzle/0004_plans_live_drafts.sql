-- Two plans instead of three, each with a number of published sites and of drafts.
-- Only touches plans saved in admin (the code defaults already have the new shape).

-- Start is gone; Pro is the normal plan.
UPDATE "settings"
SET "value" = (SELECT coalesce(jsonb_agg(p), '[]'::jsonb) FROM jsonb_array_elements("value") p WHERE p->>'id' <> 'start')
WHERE "key" = 'pricing.plans' AND "value" @> '[{"id": "start"}]'::jsonb
  AND jsonb_array_length("value") > 1;
--> statement-breakpoint
-- Limits per plan: Pro 1 published and 3 drafts, Business 3 and 5; other plans keep their old site count for both.
UPDATE "settings"
SET "value" = (
  SELECT jsonb_agg(
    CASE
      WHEN p->>'id' = 'pro' THEN (p - 'sites') || '{"liveSites": 1, "drafts": 3}'::jsonb
      WHEN p->>'id' = 'business' THEN (p - 'sites') || '{"liveSites": 3, "drafts": 5}'::jsonb
      ELSE (p - 'sites') || jsonb_build_object('liveSites', coalesce((p->>'sites')::int, 1), 'drafts', coalesce((p->>'sites')::int, 1))
    END
  )
  FROM jsonb_array_elements("value") p
)
WHERE "key" = 'pricing.plans';
--> statement-breakpoint
-- The feature lists, where they are still the old standard text.
UPDATE "settings"
SET "value" = (
  SELECT jsonb_agg(
    CASE
      WHEN p->>'id' = 'pro' AND p->'features' = '["Alt i Start", "Eget domæne", "SEO-værktøjer", "Booking-knap til jeres bookingsystem", "Google-anmeldelser"]'::jsonb
        THEN jsonb_set(p, '{features}', '["1 udgivet hjemmeside", "Op til 3 kladder", "Tekster skrevet til jer", "Hosting & SSL", "Eget domæne", "Kontaktformular med besked på mail", "Booking-knap til jeres bookingsystem", "Google-anmeldelser"]'::jsonb)
      WHEN p->>'id' = 'business' AND p->'features' = '["Alt i Pro", "Op til 3 hjemmesider", "Prioriteret support"]'::jsonb
        THEN jsonb_set(p, '{features}', '["Alt i Pro", "Op til 3 udgivne hjemmesider", "Op til 5 kladder", "Prioriteret support"]'::jsonb)
      ELSE p
    END
  )
  FROM jsonb_array_elements("value") p
)
WHERE "key" = 'pricing.plans';
