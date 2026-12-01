#!/usr/bin/env node
import crypto from 'crypto';

const jwtSecret = crypto.randomBytes(32).toString('hex');
const refreshTokenSecret = crypto.randomBytes(32).toString('hex');

console.log('\n============================================================');
console.log('  MARQUEE API - Cryptographically Secure Secrets Generator');
console.log('============================================================\n');
console.log('Generated 256-bit (64-hex character) high-entropy secrets:\n');
console.log(`JWT_SECRET=${jwtSecret}`);
console.log(`REFRESH_TOKEN_SECRET=${refreshTokenSecret}\n`);
console.log('Copy and paste the above values into your server/.env file.');
console.log('Ensure you never commit real secrets to version control.\n');
console.log('============================================================\n');
