import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import readline from 'readline';

let bridgeProcess: ChildProcess | null = null;
let requestId = 0;
const pending = new Map<string, { resolve: (v: any) => void; reject: (e: Error) => void }>();

function getBridge(): ChildProcess {
  if (bridgeProcess) return bridgeProcess;

  const scriptPath = path.join(__dirname, 'chromaBridge.py');
  // When running with tsx, __dirname is the src dir
  const python = 'C:\\Users\\Administrator\\AppData\\Local\\Programs\\Python\\Python312\\python.exe';

  bridgeProcess = spawn(python, [scriptPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const proc = bridgeProcess!;
  const rl = readline.createInterface({
    input: proc.stdout!,
    crlfDelay: Infinity,
  });

  rl.on('line', (line: string) => {
    try {
      const result = JSON.parse(line);
      // Simple protocol: line-by-line JSON
      // All pending requests resolve with the next response
      for (const [, p] of pending) {
        p.resolve(result);
        pending.clear();
        return;
      }
    } catch {
      // Ignore parse errors
    }
  });

  bridgeProcess.stderr?.on('data', (data: Buffer) => {
    console.error('[ChromaBridge]', data.toString());
  });

  bridgeProcess.on('exit', (code) => {
    console.error(`ChromaBridge exited with code ${code}`);
    bridgeProcess = null;
    for (const [, p] of pending) {
      p.reject(new Error('ChromaBridge exited'));
    }
    pending.clear();
  });

  return bridgeProcess;
}

async function sendCommand(cmd: Record<string, unknown>): Promise<any> {
  const bridge = getBridge();
  return new Promise((resolve, reject) => {
    const id = String(++requestId);
    pending.set(id, { resolve, reject });
    bridge.stdin!.write(JSON.stringify(cmd) + '\n');
    // Timeout after 30s
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error('Chroma operation timed out'));
      }
    }, 30000);
  });
}

export async function getOrCreateCollection(_projectId: string) {
  // Collection management is handled by the bridge
  return { name: `project_${_projectId}` };
}

export async function addChunks(
  projectId: string,
  chunks: { id: string; text: string; chapterId: string; chapterTitle: string; chunkIndex: number }[]
) {
  if (chunks.length === 0) return;
  await sendCommand({
    op: 'reindex',
    projectId,
    chapterId: chunks[0].chapterId,
    chunks,
  });
}

export async function queryCollection(
  projectId: string,
  queryText: string,
  topK: number = 5
) {
  const result = await sendCommand({
    op: 'query',
    projectId,
    queryText,
    nResults: topK,
  });
  return {
    documents: result.documents || [],
    metadatas: result.metadatas || [],
    distances: result.distances || [],
  };
}

export async function deleteCollection(projectId: string) {
  await sendCommand({ op: 'delete', projectId });
}

export async function collectionExists(projectId: string): Promise<boolean> {
  const result = await sendCommand({ op: 'status', projectId });
  return result.exists === true;
}
