const { fakeOverpass } = require('./fake-osm.js');
const [s, w, n, e] = process.argv.slice(2).map(Number);
process.stdout.write(JSON.stringify(fakeOverpass({ s, w, n, e }, 3)));
