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

function startCommand(command, args, label) {
  const child = spawn(command, args, {
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      CI: label === 'client' ? 'true' : process.env.CI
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
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', 'http://localhost:3000'], {
      detached: true,
      stdio: 'ignore',
      shell: false
    }).unref();
    return;
  }

  spawn('xdg-open', ['http://localhost:3000'], {
    detached: true,
    stdio: 'ignore',
    shell: false
  }).unref();
}

async function main() {
  const children = [];

  const backendAvailable = await isPortAvailable(5000);
  if (backendAvailable) {
    console.log('Starting backend on port 5000');
    children.push(startCommand('npm', ['run', 'server'], 'backend'));
  } else {
    console.log('Backend port 5000 is already in use; leaving existing backend running');
  }

  const clientAvailable = await isPortAvailable(3000);
  if (clientAvailable) {
    console.log('Starting client on port 3000');
    children.push(startCommand('npm', ['run', 'client'], 'client'));
  } else {
    console.log('Client port 3000 is already in use; leaving existing client running');
    openClientInBrowser();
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