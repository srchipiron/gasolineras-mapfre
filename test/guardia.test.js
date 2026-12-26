import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { revisar } from '../.claude/hooks/guardia.mjs';

const bash = (command) => revisar({ tool_name: 'Bash', tool_input: { command } });

test('guardia: frena lo prohibido', () => {
  for (const c of [
    'git push origin main',
    'git push -u origin desarrollo',
    'git push origin HEAD:main',
    'git -c push.negotiate=true push -u origin main',
    'git -C /x push origin desarrollo',
    'git push --force origin mi-rama',
    'git push -f origin mi-rama',
    'cd x && git push origin main',
    'GIT_TRACE=1 git push origin HEAD:desarrollo',
    'git config --global user.email a@b.c',
    'gh api -X PUT repos/srchipiron/gasolineras-mapfre/branches/main/protection',
    'gh api repos/srchipiron/gasolineras-mapfre/actions/secrets/X',
    'gh api -X DELETE repos/srchipiron/gasolineras-mapfre/git/refs/heads/main',
    'git commit -m "Arreglo hecho con claude-sonnet-5-5"',
    'git push origin +mi-rama',
    'git push origin refs/heads/main',
    'git push origin "main"',
    'git push origin HEAD:refs/heads/desarrollo',
    'gh api -X PATCH repos/srchipiron/gasolineras-mapfre -f delete_branch_on_merge=false',
    'gh api "repos/srchipiron/gasolineras-mapfre" --method PATCH -F private=true',
    'gh api -X DELETE repos/srchipiron/gasolineras-mapfre',
    'git commit -m "x" -m "Co-Authored-By: Claude Sonnet 5.6 <a@b.c>"',
  ]) assert.ok(bash(c), c);
});

test('guardia: un «git push» a secas se frena si la rama actual es main o desarrollo', () => {
  const enRama = (command, rama) => revisar({ tool_name: 'Bash', tool_input: { command } }, rama);
  for (const c of ['git push', 'git push origin', 'git push -u origin HEAD', 'git push -q']) {
    assert.ok(enRama(c, 'main'), c);
    assert.ok(enRama(c, 'desarrollo'), c);
    assert.equal(enRama(c, 'noche'), null, c);
  }
  assert.equal(enRama('git push -u origin noche', 'main'), null);
});

test('guardia: deja trabajar', () => {
  for (const c of [
    'git push -u origin gaspar-2026-12-08',
    'git -c push.negotiate=true push -u origin noche-2026-12-08',
    'git fetch origin desarrollo && git checkout -B noche origin/desarrollo',
    'git commit -m "No se sube a main sin petición"',
    "cat <<'EOF' > informe.md\ngit push origin main\nEOF",
    'npm test',
    'gh api repos/srchipiron/gasolineras-mapfre/pulls -f base=desarrollo -f head=noche',
    'gh api -X PUT repos/srchipiron/gasolineras-mapfre/pulls/12/merge -f merge_method=squash',
    'gh api -X DELETE repos/srchipiron/gasolineras-mapfre/git/refs/heads/noche-2026-12-08',
    'gh api repos/srchipiron/gasolineras-mapfre',
    'gh api -X POST repos/srchipiron/gasolineras-mapfre/actions/runs/1/rerun-failed-jobs',
    'git commit -m "Arreglo" -m "Co-Authored-By: Claude <noreply@anthropic.com>"',
    'grep -n "git push origin main" docs/PENDIENTES.md',
  ]) assert.equal(bash(c), null, c);
  assert.equal(revisar({ tool_name: 'Edit', tool_input: {} }), null);
  assert.equal(revisar(null), null);
});

test('guardia: frena de verdad (sale con 2) cuando la llama Claude Code', () => {
  const ruta = fileURLToPath(new URL('../.claude/hooks/guardia.mjs', import.meta.url));
  const mal = spawnSync(process.execPath, [ruta], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'git push origin main' } }) });
  assert.equal(mal.status, 2);
  assert.match(String(mal.stderr), /Guardia de Tréboles/);
  const bien = spawnSync(process.execPath, [ruta], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'npm test' } }) });
  assert.equal(bien.status, 0);
  assert.equal(spawnSync(process.execPath, [ruta], { input: 'no es json' }).status, 0);
});
