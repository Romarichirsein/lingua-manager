const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const axios = require('axios');

const cwd = process.cwd();
const stdoutPath = path.join(cwd, 'apps/api/runtime-debug-doc.log');
const stderrPath = path.join(cwd, 'apps/api/runtime-debug-doc.err.log');
const tracePath = path.join(cwd, 'runtime/debug-doc-trace.log');
for (const file of [stdoutPath, stderrPath, tracePath]) { try { fs.unlinkSync(file); } catch {} }
function trace(message) { fs.appendFileSync(tracePath, `${new Date().toISOString()} ${message}\n`); }

(async () => {
  const child = spawn('npm.cmd', ['run', 'start', '--workspace=api'], {
    cwd,
    shell: true,
    env: { ...process.env, DISABLE_BULLMQ: 'true', PORT: '3110' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => fs.appendFileSync(stdoutPath, chunk));
  child.stderr.on('data', (chunk) => fs.appendFileSync(stderrPath, chunk));

  try {
    trace('spawned');
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      const text = fs.existsSync(stdoutPath) ? fs.readFileSync(stdoutPath, 'utf8') : '';
      if (text.includes('Application is running on: http://localhost:3110')) break;
    }
    const text = fs.existsSync(stdoutPath) ? fs.readFileSync(stdoutPath, 'utf8') : '';
    if (!text.includes('Application is running on: http://localhost:3110')) {
      throw new Error('API did not start on 3110');
    }
    trace('api_started');

    const api = axios.create({ baseURL: 'http://localhost:3110', timeout: 10000, validateStatus: () => true });
    const suffix = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
    trace('signup');
    const signup = await api.post('/auth/signup', {
      schoolName: `Debug School ${suffix}`,
      city: 'Yaounde',
      country: 'Cameroun',
      firstName: 'Debug',
      lastName: `Admin${suffix}`,
      email: `debug.${suffix}@school.local`,
      phone: `690${suffix.slice(-6)}`,
      password: 'Admin123!',
      acceptedTerms: true,
    });
    trace(`signup_done_${signup.status}`);
    const token = new URL(signup.data.verificationUrl).searchParams.get('token');
    trace('verify');
    const verified = await api.get(`/auth/verify-email?token=${token}`);
    trace(`verify_done_${verified.status}`);
    const tokenHeader = { headers: { Authorization: `Bearer ${verified.data.access_token}` } };
    const school = await api.get('/schools/my-school', tokenHeader);
    trace('school_done');
    await api.patch('/schools/my-school/configuration', { onboardingCompleted: true }, tokenHeader);
    trace('config_done');
    const student = await api.post('/students', {
      name: `Doc Debug ${suffix}`,
      firstName: 'Doc',
      lastName: `Debug${suffix}`,
      email: `doc.${suffix}@test.local`,
      phone: `691${suffix.slice(-6)}`,
    }, tokenHeader);
    trace('student_done');
    const enrollment = await api.post('/enrollments', {
      studentId: student.data.id,
      language: 'Anglais',
      level: 'A2',
      price: 10000,
      totalPaid: 10000,
      status: 'TERMINE',
      startDate: new Date(Date.now() - 86400000 * 30).toISOString(),
      endDate: new Date().toISOString(),
    }, tokenHeader);
    trace('enrollment_done');
    const doc = await api.post(`/schools/${school.data.id}/generated-documents`, {
      type: 'CERTIFICATE',
      enrollmentId: enrollment.data.id,
      issueDate: new Date().toISOString().slice(0, 10),
      comment: 'debug',
    }, tokenHeader);
    trace(`document_done_${doc.status}`);
    const patch = await api.patch(`/schools/${school.data.id}/generated-documents/${doc.data.id}/metadata`, {
      issueDate: new Date().toISOString().slice(0, 10),
      issuePlace: 'Yaounde Centre',
      signatoryName: 'Smoke Director',
      signatoryTitle: 'Directrice',
      comment: 'debug patch',
    }, tokenHeader);
    trace(`patch_done_${patch.status}`);
    const send = await api.post(`/schools/${school.data.id}/generated-documents/${doc.data.id}/send`, {
      recipients: [`delivery.${suffix}@test.local`],
      subject: 'debug send',
      message: 'hello',
    }, tokenHeader);
    trace(`send_done_${send.status}`);
    const regen = await api.post(`/schools/${school.data.id}/generated-documents/${doc.data.id}/regenerate`, {}, tokenHeader);
    trace(`regen_done_${regen.status}`);
  } catch (error) {
    trace(`error_${error.code || error.message}`);
    if (error.response) {
      trace(`response_status_${error.response.status}`);
      fs.appendFileSync(tracePath, `${JSON.stringify(error.response.data, null, 2)}\n`);
    } else {
      fs.appendFileSync(tracePath, `${error.stack || error.message}\n`);
    }
  } finally {
    child.kill('SIGKILL');
  }
})();
