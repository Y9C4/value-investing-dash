import { selectAllRows, selectRows } from "@/lib/supabase"
import { groupCurves, type CurveRow, type StudyCurve, type StudyResult } from "@/lib/study-groups"
import { REVALIDATE_SECONDS, VALUATIONS_CACHE_TAG } from "@/lib/universe"

const RESULT_COLUMNS = "study,hypothesis,study_name,claim,metric,value,t_stat,n,quarters,verdict,sample,note,sort,as_of"
const next = { revalidate: REVALIDATE_SECONDS, tags: [VALUATIONS_CACHE_TAG] }

/** Empty on any failure (unconfigured, unreachable, views not migrated yet). */
export async function loadStudies(): Promise<{ results: StudyResult[]; curves: Record<string, StudyCurve[]> }> {
  const [results, curves] = await Promise.all([
    selectRows<StudyResult>("drift_study_results", `select=${RESULT_COLUMNS}&order=sort,hypothesis`, next),
    // Over 1000 rows, so paged.
    selectAllRows<CurveRow>("drift_study_curves", "select=study,grp,grp_label,day,car&order=study,grp,day", next),
  ])
  return results?.length ? { results, curves: groupCurves(curves ?? []) } : { results: [], curves: {} }
}

/** One study's results without its curves. */
export async function loadStudyResults(study: string): Promise<StudyResult[]> {
  return (await selectRows<StudyResult>("drift_study_results", `select=${RESULT_COLUMNS}&study=eq.${encodeURIComponent(study)}&order=sort,hypothesis`, next)) ?? []
}
