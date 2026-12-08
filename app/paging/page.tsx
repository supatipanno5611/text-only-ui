// 쪽 넘김 예시 (/paging). 긴 글을 components/pager.tsx 로 보여 준다.
// 쓰는 속도·진하기는 content/config.ts 의 paging, 글은 content/sample.txt.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pager } from "@/components/pager";

const text = await readFile(join(process.cwd(), "content", "sample.txt"), "utf-8");

export default function PagingExample() {
  return <Pager text={text} />;
}
