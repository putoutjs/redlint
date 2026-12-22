import {createRequire} from 'node:module';
import {operator, parse} from 'putout';
import {branch as _branch} from '@putout/processor-filesystem';
import {codeFrameColumns} from '@putout/babel';
import {getFixtureNames} from './get-fixture-names/index.js';
import {initFixture} from './init-fixture/index.js';
import {readFixture} from './read-fixture/index.js';
import {run} from './run/run.js';
import {compareFiles} from './compare-files.js';

const createLog = (output) => (a) => {
    output.push(`${a}\n`);
};

const {
    readFileContent,
    getFilename,
    getRootDirectory,
    getFile,
} = operator;

const SUCCESS = '🍀';
const FAIL = '🍄';

export const test = (filesystem, overrides = {}) => {
    const {branch = _branch} = overrides;
    
    const [{source}] = branch(filesystem);
    const ast = parse(source);
    
    const root = getRootDirectory(ast);
    const [index, spec] = getFile(root, ['index.js', 'index.spec.js']);
    
    if (!spec)
        return [
            Error(`No 'index.spec.js' found`),
        ];
    
    if (!index)
        return [
            Error(`No 'index.js' found`),
        ];
    
    const specContent = readFileContent(spec);
    const names = getFixtureNames(specContent);
    
    initFixture(ast, names);
    
    const fixture = readFixture(ast);
    
    const plugin = readFileContent(index);
    const filename = getFilename(index);
    const require = createRequire(filename);
    const options = buildOptions(names);
    
    const output = ['\n'];
    const log = createLog(output);
    
    for (const [name, [incorrect, correct]] of fixture) {
        const transformed = run(plugin, {
            require,
            incorrect,
            options: options[name],
        });
        
        const status = correct === transformed ? SUCCESS : FAIL;
        
        log(`# ${status} ${name}`);
        
        if (status === SUCCESS)
            continue;
        
        const differentFiles = compareFiles({
            correct,
            transformed,
        });
        
        if (differentFiles.length) {
            log('');
            log(differentFiles);
            continue;
        }
        
        if (!transformed || !correct)
            continue;
        
        log('');
        log(`## ✅ Expected\n`);
        
        log(codeFrameColumns(correct, {}, {
            highlightCode: true,
        }));
        log('  ');
        log(`## ❌ Received\n`);
        log(codeFrameColumns(
            transformed,
            {},
            {
                highlightCode: true,
            },
        ));
        log('');
    }
    
    return [null, output.join('')];
};

const cutExtension = (a) => a.replace('.js', '');

function buildOptions(names) {
    const options = {};
    
    for (const [name, , currentOptions] of names) {
        options[cutExtension(name)] = currentOptions;
    }
    
    return options;
}
