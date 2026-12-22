// TypeScript Worker의 maskPii를 bun으로 불러 같은 입력표를 돌리는 시험용 진입점.
// 입력(stdin): {"module": "workers/_shared/mask-pii.ts", "texts": [...]}
// 출력(stdout): 마스킹된 문자열 배열
import path from "node:path";

const input = JSON.parse(await Bun.stdin.text());
const root = path.resolve(import.meta.dir, "..", "..");
const { maskPii } = await import(path.join(root, input.module));
process.stdout.write(JSON.stringify(input.texts.map((t: string) => maskPii(t))));
