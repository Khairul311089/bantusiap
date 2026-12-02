const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

// Resolve Next build paths from the physical project directory, including junctions.
process.chdir(fs.realpathSync.native(__dirname));
const cli = require.resolve('next/dist/bin/next');
process.argv[1] = cli;
import(pathToFileURL(cli).href).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
