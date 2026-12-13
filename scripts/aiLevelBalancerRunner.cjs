const fs = require('fs');
const path = require('path');
const workspaceRoot = fs.existsSync(path.resolve(process.cwd(), 'frontend'))
  ? process.cwd()
  : path.resolve(process.cwd(), '..');
const typescript = require(path.join(workspaceRoot, 'frontend', 'node_modules', 'typescript'));

require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const output = typescript.transpileModule(source, {
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2020,
    },
  }).outputText;
  module._compile(output, filename);
};

require(path.join(workspaceRoot, 'scripts', 'aiLevelBalancer.ts'));
