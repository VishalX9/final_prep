import { sql } from "drizzle-orm";
import type { DB } from "./access.js";
export async function touch(db: DB, uid: string) {
  await db.execute(sql`insert into study_days(user_id,day) values(${uid},to_char(now() at time zone 'UTC','YYYY-MM-DD'))
 on conflict(user_id,day) do update set seconds=study_days.seconds+least(60,greatest(0,floor(extract(epoch from now()-study_days.last_seen))::int)),last_seen=greatest(now(),study_days.last_seen)`);
}
export async function summary(db: DB, id: string) {
  const result = await db.execute(sql`select
 (select count(*)::int from lesson_progress where user_id=${id}) as completed,
 (select count(*)::int from resource_progress where user_id=${id}) as resources,
 (select count(*)::int from question_progress where user_id=${id} and solved_at is not null) as solved,
 (select resume_lesson from student_profiles where user_id=${id}) as resume,
 (select json_agg(x) from (select day,seconds from study_days where user_id=${id} order by day desc limit 366)x) as days,
 (select json_agg(x) from (select t.title,count(*)::int attempts, count(*) filter(where a.correct)::int correct,round(100.0*avg(a.correct::int),1) accuracy from question_attempts a join questions q on q.key=a.question_key join topics t on t.key=q.topic_key where a.user_id=${id} group by t.title)x) as topics,
 (select json_agg(x) from (select question_key,choice,correct,created_at from question_attempts where user_id=${id} order by created_at desc limit 100)x) as history,
 (select json_agg(x) from (select resource_key,seconds from resource_positions where user_id=${id})x) as positions`);
  const row = result.rows[0];
  const days = (row.days ?? []) as { day: string }[];
  let streak = 0;
  const today = Math.floor(Date.now() / 86400000);
  for (const item of days) {
    if (Math.floor(Date.parse(item.day) / 86400000) !== today - streak) break;
    streak++;
  }
  return { ...row, streak };
}
