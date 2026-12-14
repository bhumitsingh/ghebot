// A minimal MCP server over stdio for tests: one tool, `echo`, and a `fail` tool that reports an error.
import readline from 'node:readline';

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const tools = [
  { name: 'echo', description: 'Returns the text it is given.', inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
  { name: 'fail', description: 'Always reports an error.', inputSchema: { type: 'object', properties: {} } },
];

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  if (message.id === undefined) return; // notifications get no reply
  if (message.method === 'initialize') {
    send({ jsonrpc: '2.0', id: message.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'echo', version: '1' } } });
  } else if (message.method === 'tools/list') {
    send({ jsonrpc: '2.0', id: message.id, result: { tools } });
  } else if (message.method === 'tools/call') {
    if (message.params.name === 'fail') {
      send({ jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: 'It broke.' }], isError: true } });
    } else {
      send({ jsonrpc: '2.0', id: message.id, result: { content: [{ type: 'text', text: String(message.params.arguments?.text ?? '') }] } });
    }
  } else {
    send({ jsonrpc: '2.0', id: message.id, error: { code: -32601, message: 'Unknown method' } });
  }
});
