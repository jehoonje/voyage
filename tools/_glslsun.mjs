import * as THREE from 'three';
import { writeFileSync } from 'fs';
import { execSync } from 'child_process';
const grassSrc = await import('../src/grass.js').catch((e) => null);
