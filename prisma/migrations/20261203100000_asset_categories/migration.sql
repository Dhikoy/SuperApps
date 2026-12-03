-- Kategori aset baru (Perangkat Elektronik / Furnitur / Peralatan / Lainnya).
-- Hanya mengubah aset berkategori lama "Asset Kantor" atau kosong; kategori lain (mis. "Asset Ruko") dibiarkan.
-- Urutan penting: "Lemari Es" = Peralatan, "TV ... & Rak" = Perangkat Elektronik.

UPDATE "Asset" SET "category" = 'Perangkat Elektronik'
WHERE ("category" IS NULL OR TRIM("category") IN ('', 'Asset Kantor'))
  AND ("laptop" LIKE '%laptop%' OR "laptop" LIKE '%notebook%' OR "laptop" LIKE '%iphone%' OR "laptop" LIKE '%handphone%'
    OR "laptop" LIKE '%tablet%' OR "laptop" LIKE '%ipad%' OR "laptop" LIKE 'pc %' OR "laptop" LIKE '% pc %' OR "laptop" = 'pc'
    OR "laptop" LIKE '%komputer%' OR "laptop" LIKE '%monitor%' OR "laptop" LIKE '%printer%' OR "laptop" LIKE '%scanner%'
    OR "laptop" LIKE '%projector%' OR "laptop" LIKE '%proyektor%' OR "laptop" LIKE 'tv %' OR "laptop" LIKE '% tv %' OR "laptop" = 'tv'
    OR "laptop" LIKE '%camera%' OR "laptop" LIKE '%kamera%' OR "laptop" LIKE '%cctv%' OR "laptop" LIKE '%sound%'
    OR "laptop" LIKE '%speaker%' OR "laptop" LIKE '%router%' OR "laptop" LIKE '%modem%' OR "laptop" LIKE '%adapter%'
    OR "laptop" LIKE '%adaptor%' OR "laptop" LIKE '%charger%');

UPDATE "Asset" SET "category" = 'Peralatan'
WHERE ("category" IS NULL OR TRIM("category") IN ('', 'Asset Kantor'))
  AND ("laptop" LIKE '%dispenser%' OR "laptop" LIKE '%lemari es%' OR "laptop" LIKE '%kulkas%' OR "laptop" LIKE '%magic com%'
    OR "laptop" LIKE '%magicom%' OR "laptop" LIKE '%rice cooker%' OR "laptop" LIKE '%kipas%' OR "laptop" LIKE 'ac %'
    OR "laptop" LIKE '% ac %' OR "laptop" = 'ac' OR "laptop" LIKE '%whiteboard%' OR "laptop" LIKE '%papan tulis%');

UPDATE "Asset" SET "category" = 'Furnitur'
WHERE ("category" IS NULL OR TRIM("category") IN ('', 'Asset Kantor'))
  AND ("laptop" LIKE '%meja%' OR "laptop" LIKE '%kursi%' OR "laptop" LIKE '%lemari%' OR "laptop" LIKE '%rak %'
    OR "laptop" LIKE '% rak%' OR "laptop" = 'rak' OR "laptop" LIKE '%sofa%' OR "laptop" LIKE '%loker%' OR "laptop" LIKE '%filing%');

UPDATE "Asset" SET "category" = 'Lainnya'
WHERE "category" IS NULL OR TRIM("category") IN ('', 'Asset Kantor');
