// Worker 쪽 toStgBridgeRecord 를 bun 으로 불러 같은 입력표를 돌리는 시험용 진입점.
// 입력(stdin): {"row": {...}, "secret": "..."}   출력(stdout): 브리지 레코드 JSON
import path from "node:path";

const input = JSON.parse(await Bun.stdin.text());
const root = path.resolve(import.meta.dir, "..", "..");
const { toStgBridgeRecord } = await import(path.join(root, "workers/_shared/stg-bridge-export.ts"));
const record = await toStgBridgeRecord(input.row, { customerRefSecret: input.secret });
process.stdout.write(JSON.stringify(record));
