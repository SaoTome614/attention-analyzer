const { spawn, execSync } = require('child_process');

function isPortAvailable(port) {
  try {
    const output = execSync(`netstat -ano -p TCP | findstr LISTENING | findstr :${port}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    });

    const lines = output.split(/\r?\n/).filter(Boolean);
    return !lines.some((line) => line.toUpperCase().includes('LISTENING'));
  } catch (error) {
    return true;
  }
}

function findAvailablePort(startPort, range = 100) {
  for (let i = 0; i < range; i += 1) {
    const port = startPort + i;
    if (isPortAvailable(port)) {
      return port;
    }
  }
  return null;
}

function startCommand(command, args, label, extraEnv = {}) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      CI: label === 'client' ? 'true' : process.env.CI,
      ...extraEnv
    }
  });

  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`${label} exited with code ${code}`);
    }
  });

  return child;
}

function openClientInBrowser() {
  // kept for backwards compatibility; prefer openClientInBrowser(port)
  openClientInBrowserWithPort(3000);
}

function openClientInBrowserWithPort(port) {
  const url = `http://localhost:${port}`;
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], {
      detached: true,
      stdio: 'ignore',
      shell: false
    }).unref();
    return;
  }

  spawn('xdg-open', [url], {
    detached: true,
    stdio: 'ignore',
    shell: false
  }).unref();
}

async function main() {
  const children = [];

  // choose backend port automatically within range
  const backendPort = findAvailablePort(5000, 100);
  if (backendPort) {
    console.log(`Starting backend on port ${backendPort}`);
    children.push(startCommand('npm', ['run', 'server'], 'backend', { PORT: `${backendPort}` }));
  } else {
    console.log('No available backend port found in range 5000-5099; leaving existing backend running if present');
  }

  // choose client port automatically within range
  const clientPort = findAvailablePort(3000, 100);
  if (clientPort) {
    console.log(`Starting client on port ${clientPort}`);
    // Prevent CRA from opening a browser tab itself; we'll open a single controlled tab.
    children.push(startCommand('npm', ['run', 'client'], 'client', { PORT: `${clientPort}`, BROWSER: 'none' }));
    openClientInBrowserWithPort(clientPort);
  } else {
    console.log('No available client port found in range 3000-3099; leaving existing client running if present');
    openClientInBrowserWithPort(3000);
  }

  if (children.length === 0) {
    console.log('Both dev servers are already running. Nothing to start.');
    return;
  }

  const shutdown = () => {
    for (const child of children) {
      if (!child.killed) {
        child.kill();
      }
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error) => {
  console.error('Failed to start development servers:', error);
  process.exit(1);
});