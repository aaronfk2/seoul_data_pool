import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { topology } from 'topojson-server'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const root = path.resolve(__dirname, '..')
const sourcePath = path.join(root, 'data', 'processed', 'seoul-districts.geo.json')
const outputPath = path.join(root, 'public', 'data', 'seoul-districts.topo.json')

const geojson = JSON.parse(fs.readFileSync(sourcePath, 'utf8'))
const topo = topology({ districts: geojson }, 1e5)

fs.mkdirSync(path.dirname(outputPath), { recursive: true })
fs.writeFileSync(outputPath, JSON.stringify(topo))

console.log(`[done] ${outputPath}`)
