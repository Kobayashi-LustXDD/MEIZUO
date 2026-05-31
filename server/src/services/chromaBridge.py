"""ChromaDB bridge for Node.js - invoked as child process."""
import sys
import json
import chromadb
from chromadb.config import Settings

client = chromadb.Client(Settings(
    chroma_server_grpc_port=None,
    is_persistent=True,
    persist_directory='/tmp/meizuo_chroma',
    anonymized_telemetry=False
))

def handle_command(cmd):
    op = cmd.get('op')

    if op == 'heartbeat':
        return {'ok': True}

    elif op == 'reindex':
        """Delete existing chunks for chapter, then add new ones."""
        project_id = cmd['projectId']
        collection_name = f'project_{project_id}'

        # Delete existing chunks for this chapter
        chapter_id = cmd['chapterId']

        try:
            coll = client.get_or_create_collection(collection_name)
            # Delete existing chunks for this chapter
            existing = coll.get(where={'chapterId': chapter_id})
            if existing and existing['ids']:
                coll.delete(ids=existing['ids'])
        except Exception:
            coll = client.create_collection(collection_name)

        chunks = cmd['chunks']
        if chunks:
            coll.add(
                ids=[c['id'] for c in chunks],
                documents=[c['text'] for c in chunks],
                metadatas=[{
                    'chapterId': c['chapterId'],
                    'chapterTitle': c['chapterTitle'],
                    'chunkIndex': c['chunkIndex']
                } for c in chunks]
            )
        return {'chunksCount': len(chunks)}

    elif op == 'query':
        project_id = cmd['projectId']
        collection_name = f'project_{project_id}'
        coll = client.get_collection(collection_name)
        results = coll.query(
            query_texts=[cmd['queryText']],
            n_results=cmd.get('nResults', 5),
            include=['documents', 'metadatas', 'distances']
        )
        return {
            'documents': results['documents'],
            'metadatas': results['metadatas'],
            'distances': results['distances']
        }

    elif op == 'delete':
        project_id = cmd['projectId']
        collection_name = f'project_{project_id}'
        try:
            client.delete_collection(collection_name)
        except Exception:
            pass
        return {'ok': True}

    elif op == 'status':
        project_id = cmd['projectId']
        collection_name = f'project_{project_id}'
        try:
            coll = client.get_collection(collection_name)
            count = coll.count()
            return {'exists': True, 'count': count}
        except Exception:
            return {'exists': False, 'count': 0}

    return {'error': f'Unknown op: {op}'}

if __name__ == '__main__':
    import io
    # Use binary stdin with UTF-8 encoding to preserve Chinese characters
    stdin = io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8')
    for line in stdin:
        line = line.strip()
        if not line:
            continue
        try:
            cmd = json.loads(line)
            result = handle_command(cmd)
            # Use binary stdout for output
            out = json.dumps(result, ensure_ascii=False) + '\n'
            sys.stdout.buffer.write(out.encode('utf-8'))
            sys.stdout.buffer.flush()
        except Exception as e:
            err = json.dumps({'error': str(e)}) + '\n'
            sys.stdout.buffer.write(err.encode('utf-8'))
            sys.stdout.buffer.flush()
