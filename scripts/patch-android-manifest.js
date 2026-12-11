const fs = require('fs');
const path = require('path');

const manifestPath = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  console.log('AndroidManifest.xml not found yet, skipping patch.');
  process.exit(0);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.INTERNET',
  'android.permission.READ_MEDIA_VIDEO',
  'android.permission.READ_MEDIA_AUDIO',
  'android.permission.READ_EXTERNAL_STORAGE'
];

for (const perm of permissions) {
  if (!xml.includes(perm)) {
    const tag = perm === 'android.permission.READ_EXTERNAL_STORAGE'
      ? `    <uses-permission android:name="${perm}" android:maxSdkVersion="32" />`
      : `    <uses-permission android:name="${perm}" />`;
    xml = xml.replace('</manifest>', `${tag}\n</manifest>`);
  }
}

if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace('<application', '<application android:usesCleartextTraffic="true"');
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Patched AndroidManifest.xml successfully.');

// 优化 gradle.properties：提升 CI 构建稳定性
const gradlePropsPath = path.join(__dirname, '..', 'android', 'gradle.properties');
if (fs.existsSync(gradlePropsPath)) {
  let props = fs.readFileSync(gradlePropsPath, 'utf8');
  const opts = [
    'org.gradle.daemon=false',
    'org.gradle.parallel=true',
    'org.gradle.jvmargs=-Xmx2048m',
    'org.gradle.configureondemand=false'
  ];
  for (const o of opts) {
    const key = o.split('=')[0];
    if (props.includes(key)) {
      props = props.replace(new RegExp('^' + key.replace(/\./g, '\\.') + '=.*$', 'm'), o);
    } else {
      props += '\n' + o;
    }
  }
  fs.writeFileSync(gradlePropsPath, props, 'utf8');
  console.log('Optimized gradle.properties for CI.');
}
