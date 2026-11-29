-- 3D studio: part types beyond body/closure/insert. Built in: nozzle (eye and lip applicators); others
-- are defined by operators in product.parts → kinds. Rolling back: the previous release reads any
-- kind it does not know as a closure.
ALTER TABLE cad_models DROP CONSTRAINT IF EXISTS cad_models_kind_check;
ALTER TABLE cad_models ADD CONSTRAINT cad_models_kind_id CHECK (kind ~ '^[a-z][a-z0-9-]{0,31}$');
