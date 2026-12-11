// Export verified packaged captures for a signed-in database SQL editor.
// Uses the same normalization and immutable replay rules as lib/lium.mjs.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { readCapture } from '../lib/acquisition.mjs';
import { parseLium, LIUM_NODES_URL, EXACT_A100_NAME } from '../lib/lium.mjs';

const schemaColumns = {
  providers: ['provider_id','name','website'],
  gpu_models: ['gpu_model_id','name','vram_gb'],
  rental_offers: ['offer_id','provider_id','gpu_model_id','source_name','source_offer_id','source_url','native_gpu_name','gpu_count','rental_mode','region','revision'],
  rental_observations: ['offer_id','observed_at','source_updated_at','price_per_gpu_hour','currency','available'],
  workload_gpu_types: ['native_gpu_name','gpu_model_id','mapping_source_url'],
  workload_jobs: ['job_id','native_gpu_name','organization_id','cpu_request','gpu_request','worker_count','submit_time_seconds','duration_seconds','job_type'],
};
const literal = value => "'" + value.replaceAll("'", "''") + "'";
function dollar(value, prefix) {
  const tag = '$' + prefix + '_' + createHash('sha256').update(value).digest('hex').slice(0,16) + '$';
  if (value.includes(tag)) throw new Error('Unexpected dollar-quote delimiter collision');
  return tag + value + tag;
}

export async function buildNeonImportSql(files) {
  const dictionary = [];
  const dictionaryMap = new Map();
  function identityId(offer) {
    const identity = [offer.nativeGpuName, offer.gpuModelName !== null, offer.gpuCount, offer.rentalMode, offer.region];
    const key = JSON.stringify(identity);
    if (!dictionaryMap.has(key)) { dictionaryMap.set(key,dictionary.length); dictionary.push(identity); }
    return dictionaryMap.get(key);
  }
  const captures = [];
  for (const file of files) {
    const {payload,metadata} = await readCapture(file);
    const parsed = parseLium(payload,metadata.observedAt);
    captures.push({observedAt:parsed.observedAt,sourceUpdatedAt:parsed.sourceUpdatedAt,
      sha256:metadata.sha256, sourceFile:file.split('/').at(-1),
      // Compact rows: [source offer ID, identity dictionary index, USD price, availability].
      rows:parsed.offers.map(o=>[o.sourceOfferId,identityId(o),o.pricePerGpuHour,o.available])});
  }
  captures.sort((a,b)=>a.observedAt.localeCompare(b.observedAt));
  const data = JSON.stringify({identities:dictionary,captures});
  const body = `
DECLARE
  v_data jsonb := ${dollar(data,'capture_data')}::jsonb;
  v_expected jsonb := ${literal(JSON.stringify(schemaColumns))}::jsonb;
  v_table text; v_columns jsonb; v_actual text[];
  v_capture jsonb; v_row jsonb; v_identity jsonb;
  v_observed timestamptz; v_updated timestamptz;
  v_source_id text; v_native text; v_gpu_count integer; v_mode text; v_region text;
  v_price numeric; v_available boolean; v_provider bigint; v_a100 bigint; v_gpu bigint;
  v_latest rental_offers%ROWTYPE; v_latest_found boolean; v_offer bigint;
  v_replays bigint; v_replay_same boolean; v_newer boolean;
  v_inserted bigint := 0; v_replayed bigint := 0; v_revisions bigint := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('computescope:lium-import'));
  FOR v_table,v_columns IN SELECT key,value FROM jsonb_each(v_expected) LOOP
    SELECT array_agg(column_name::text ORDER BY ordinal_position) INTO v_actual
      FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=v_table;
    IF v_actual IS DISTINCT FROM ARRAY(SELECT jsonb_array_elements_text(v_columns)) THEN
      RAISE EXCEPTION 'Incompatible team schema: %',v_table;
    END IF;
  END LOOP;
  INSERT INTO providers(name,website) VALUES ('Lium','https://lium.io') ON CONFLICT(name) DO NOTHING;
  SELECT provider_id INTO STRICT v_provider FROM providers WHERE name='Lium';
  INSERT INTO gpu_models(name,vram_gb) VALUES (${literal(EXACT_A100_NAME)},80) ON CONFLICT(name) DO NOTHING;
  SELECT gpu_model_id INTO STRICT v_a100 FROM gpu_models WHERE name=${literal(EXACT_A100_NAME)} AND vram_gb=80;
  FOR v_capture IN SELECT value FROM jsonb_array_elements(v_data->'captures') LOOP
    v_observed := (v_capture->>'observedAt')::timestamptz;
    v_updated := (v_capture->>'sourceUpdatedAt')::timestamptz;
    FOR v_row IN SELECT value FROM jsonb_array_elements(v_capture->'rows') LOOP
      v_source_id := v_row->>0;
      v_identity := (v_data->'identities')->((v_row->>1)::integer);
      v_native := v_identity->>0;
      v_gpu := CASE WHEN (v_identity->>1)::boolean THEN v_a100 ELSE NULL END;
      v_gpu_count := (v_identity->>2)::integer;
      v_mode := v_identity->>3; v_region := v_identity->>4;
      v_price := (v_row->>2)::numeric; v_available := (v_row->>3)::boolean;
      -- Replay is checked across all revisions before chronology/latest identity.
      SELECT COUNT(*),BOOL_AND(
        r.source_updated_at IS NOT DISTINCT FROM v_updated
        AND r.price_per_gpu_hour IS NOT DISTINCT FROM v_price
        AND r.currency IS NOT DISTINCT FROM 'USD'::char(3)
        AND r.available IS NOT DISTINCT FROM v_available
        AND o.provider_id = v_provider AND o.gpu_model_id IS NOT DISTINCT FROM v_gpu
        AND o.source_url=${literal(LIUM_NODES_URL)} AND o.native_gpu_name=v_native
        AND o.gpu_count IS NOT DISTINCT FROM v_gpu_count
        AND o.rental_mode IS NOT DISTINCT FROM v_mode AND o.region IS NOT DISTINCT FROM v_region
      ) INTO v_replays,v_replay_same
        FROM rental_offers o JOIN rental_observations r USING(offer_id)
        WHERE o.source_name='lium' AND o.source_offer_id=v_source_id AND r.observed_at=v_observed;
      IF v_replays > 0 THEN
        IF v_replays <> 1 OR NOT COALESCE(v_replay_same,FALSE) THEN
          RAISE EXCEPTION 'Conflicting replay for Lium node %',v_source_id;
        END IF;
        v_replayed := v_replayed + 1;
        CONTINUE;
      END IF;
      SELECT MAX(r.observed_at)>v_observed INTO v_newer
        FROM rental_offers o JOIN rental_observations r USING(offer_id)
        WHERE o.source_name='lium' AND o.source_offer_id=v_source_id;
      IF v_newer THEN RAISE EXCEPTION 'Out-of-order new capture for Lium node %',v_source_id; END IF;
      SELECT * INTO v_latest FROM rental_offers
        WHERE source_name='lium' AND source_offer_id=v_source_id ORDER BY revision DESC LIMIT 1;
      v_latest_found := FOUND;
      IF v_latest_found AND v_latest.provider_id=v_provider
        AND v_latest.gpu_model_id IS NOT DISTINCT FROM v_gpu
        AND v_latest.source_url=${literal(LIUM_NODES_URL)} AND v_latest.native_gpu_name=v_native
        AND v_latest.gpu_count IS NOT DISTINCT FROM v_gpu_count
        AND v_latest.rental_mode IS NOT DISTINCT FROM v_mode
        AND v_latest.region IS NOT DISTINCT FROM v_region THEN
        v_offer := v_latest.offer_id;
      ELSE
        INSERT INTO rental_offers(provider_id,gpu_model_id,source_name,source_offer_id,source_url,native_gpu_name,gpu_count,rental_mode,region,revision)
          VALUES(v_provider,v_gpu,'lium',v_source_id,${literal(LIUM_NODES_URL)},v_native,v_gpu_count,v_mode,v_region,
            CASE WHEN v_latest_found THEN v_latest.revision+1 ELSE 1 END)
          RETURNING offer_id INTO v_offer;
        v_revisions := v_revisions+1;
      END IF;
      INSERT INTO rental_observations(offer_id,observed_at,source_updated_at,price_per_gpu_hour,currency,available)
        VALUES(v_offer,v_observed,v_updated,v_price,'USD',v_available);
      v_inserted := v_inserted+1;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'ComputeScope rental import: % inserted, % identical replays, % new offer revisions',v_inserted,v_replayed,v_revisions;
END
`;
  const provenance = captures.map(c=>`-- ${c.sourceFile}: observed ${c.observedAt}; source ${c.sourceUpdatedAt}; ${c.rows.length} observations; raw SHA-256 ${c.sha256}`).join('\n');
  return `-- ComputeScope: additive import of verified real Lium captures.\n-- Generated from readCapture + parseLium; one atomic DO statement.\n-- No schema creation, deletes, updates, availability overrides, or workload changes.\n-- Source: ${LIUM_NODES_URL}\n${provenance}\nDO ${dollar(body,'computescope_import')} LANGUAGE plpgsql;\n`;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const files = ['lium-2026-12-11.json.gz','lium-2026-12-11T17-50.json.gz'].map(name=>fileURLToPath(new URL('../datasets/'+name,import.meta.url)));
  const output = resolve(process.argv[2] ?? '/workspace/shared/computescope-neon-import.sql');
  const sql = await buildNeonImportSql(files);
  await mkdir(dirname(output),{recursive:true});
  await writeFile(output,sql,{mode:0o600});
  console.log(JSON.stringify({file:output,bytes:Buffer.byteLength(sql),sha256:createHash('sha256').update(sql).digest('hex')},null,2));
}
