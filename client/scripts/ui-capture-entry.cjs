const { app } = require('electron');
app.commandLine.appendSwitch('remote-debugging-port', '9333');
require('../electron/main.cjs');