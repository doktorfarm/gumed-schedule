// Prints SQL that fills an empty shared plan with the demo classes:
// node supabase/seed.mjs 2026-12-22
import { seed } from "../demo.ts";
const day = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(day || "")) throw Error("Give a first day");
const lessons = JSON.stringify(seed(day).events).replaceAll("'", "''");
console.log(`insert into public.lessons
select (x ->> 'id')::bigint, x
from jsonb_array_elements('${lessons}'::jsonb) x
where not exists (select from public.lessons);
update public.plan set version = version + 1 where id;`);
