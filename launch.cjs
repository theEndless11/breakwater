// Interactive Windows launcher. Bind only to the address the host chooses.
const { createServer } = require('./server.cjs')
const { networkInterfaces } = require('node:os')
const { createInterface } = require('node:readline/promises')
const { spawn } = require('node:child_process')
async function main() {
  const addrs = Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    addresses
      .filter(
        (n) =>
          n.family === 'IPv4' &&
          !n.internal &&
          /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(n.address),
      )
      .map((n) => ({ name, host: n.address })),
  )
  const options = [{ name: 'This PC only', host: '127.0.0.1' }, ...addrs]
  console.log('\n  BREAKWATER   /   CO-OP\n')
  options.forEach(({ name, host }, i) => console.log('  ' + (i + 1) + '   ' + name + '   ' + host))
  console.log('\nChoose a shared adapter only on a trusted private network.')
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  const input = await prompt.question('Host on which connection? [1] ')
  prompt.close()
  const selection = options[Number(input.trim() || 1) - 1]
  if (!selection) throw Error('Choose one of the numbered options.')
  const server = createServer()
  const { host } = selection
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(8080, host, resolve)
  })
  const url = 'http://' + host + ':8080/'
  console.log('\nOpen ' + url + ' in both browsers. Select Co-op, then create or join a room.')
  console.log('Keep this window open during the mission. Ctrl+C stops the server.')
  if (process.platform === 'win32') {
    const browser = spawn('explorer.exe', [url], { stdio: 'ignore', windowsHide: true })
    browser.on('error', () => console.log('Open the address above manually.'))
  }
}
main().catch((error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Port 8080 is busy. Close the previous server before restarting.'
      : error.message,
  )
  process.exitCode = 1
})
