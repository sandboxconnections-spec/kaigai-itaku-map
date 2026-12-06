// 入口。中身は handler.ts（試験から読み込めるように分けている）
import { handle } from "./handler.ts";

Deno.serve((req) => handle(req));
