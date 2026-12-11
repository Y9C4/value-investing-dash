-- The anomaly stage reads its studies back instead of rebuilding them from the whole price history every day.

begin;

alter table drift.study_curves add column drift_se float8[];

comment on column drift.study_curves.drift_se is
  'On the row for day d: the standard error of curve[k] - curve[d] by day k, null up to d. No row means all null.';

commit;
