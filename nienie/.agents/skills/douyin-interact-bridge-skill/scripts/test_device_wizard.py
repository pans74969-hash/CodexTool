"""Verify the iPhone wired wizard never enters wireless pairing."""
import importlib.util
import json
import threading
import os
import re
import signal
import shutil
import subprocess
import tempfile
import urllib.request
from pathlib import Path
import sys
import types
import unittest
from unittest.mock import Mock, patch

try:
    import qrcode
except ImportError:
    sys.modules['qrcode'] = types.ModuleType('qrcode')
path = Path(__file__).resolve().parents[1] / 'assets/gamedock-cli/skills/gamedock-cli/scripts/wireless/wizard.py'
spec = importlib.util.spec_from_file_location('device_wizard', path)
wizard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wizard)


class WiredWizardTests(unittest.TestCase):
    def make(self):
        w = wizard.Wizard('proxy', ['node', 'cli'], '127.0.0.1', None)
        w.state.update(udid='test-phone', step=1)
        w.setup = Mock()
        w.usb = Mock(return_value=['test-phone'])
        w.read_processes = Mock(return_value=10)
        return w

    def test_usb_finishes_without_wireless(self):
        w = self.make()
        with patch.object(wizard, 'command') as command:
            w.advance()
        w.setup.assert_called_once_with('test-phone')
        command.assert_not_called()
        self.assertTrue(w.state['done'])
        self.assertTrue(w.state['wired'])
        self.assertEqual(w.steps(), wizard.USB_STEPS)

    def test_disconnected_usb_does_not_finish(self):
        w = self.make()
        w.usb.return_value = []
        with self.assertRaises(RuntimeError):
            w.advance()
        self.assertFalse(w.state['done'])

    def test_failed_setup_does_not_finish(self):
        w = self.make()
        w.setup.side_effect = RuntimeError('trust required')
        with self.assertRaises(RuntimeError):
            w.advance()
        w.read_processes.assert_not_called()
        self.assertFalse(w.state['done'])

    def test_wireless_still_prepares_pairing(self):
        w = self.make()
        w.state.update(connection='wireless')
        w.make_qr = Mock()
        with patch.object(wizard, 'command') as command:
            w.advance()
        self.assertIn('pair', command.call_args.args)
        w.make_qr.assert_called_once()
        self.assertFalse(w.state['done'])
        self.assertEqual(w.steps(), wizard.STEPS)

    def test_apple_signing_network_errors_show_retry_hint(self):
        for error in ['requestTicket: failed to send request: Post "https://gs.apple.com": timeout',
                      'requestTicket: x509: certificate signed by unknown authority',
                      'https://gs.apple.com: context deadline exceeded']:
            with self.subTest(error=error):
                w = self.make()
                w.state.update(step=3)
                def fail():
                    raise RuntimeError(error)
                w.run(fail)
                self.assertIn('VPN', w.state['hint'])
                self.assertIn('重新检测', w.state['hint'])
                self.assertEqual(w.state['error'], error)
                self.assertFalse(w.state['done'])

    def test_unrelated_mount_error_does_not_blame_vpn(self):
        w = self.make()
        w.state.update(step=3)
        def fail():
            raise RuntimeError('mount_failed: image does not match device')
        w.run(fail)
        self.assertEqual(w.state['hint'], '')

    def test_mount_retry_resumes_current_step(self):
        w = self.make()
        w.state.update(step=3, error='requestTicket: failed to send request', pcReady=True)
        w.start_worker = Mock()
        w.action('retry')
        w.start_worker.assert_called_once_with(w.advance)
        self.assertEqual(w.state['error'], '')
        self.assertEqual(w.state['step'], 3)

    def test_entry_selects_connection(self):
        for action, connection in [('start-wired', 'usb'), ('start', 'wireless')]:
            w = self.make()
            w.state.update(step=0, pcReady=True, devices=[{'id': 'test-phone'}])
            w.start_worker = Mock()
            w.action(action, 'test-phone')
            self.assertEqual(w.state['connection'], connection)
            w.start_worker.assert_called_once()


class RecheckWizardTests(unittest.TestCase):
    def make(self):
        w = WiredWizardTests().make()
        w.state.update(step=4, done=True, wired=True)
        return w

    def run_check(self, w, report):
        response = Mock(returncode=0 if report.get('ready') else 1,
                        stdout=json.dumps(report), stderr='')
        with patch.object(wizard.subprocess, 'run', return_value=response) as run:
            w.action('recheck')
            w.worker.join(timeout=2)
            self.assertFalse(w.worker.is_alive())
        return run

    def test_closed_developer_mode_revokes_success(self):
        w = self.make()
        run = self.run_check(w, {'ready': False, 'steps': [
            {'name': 'developer_mode', 'status': 'failed', 'message': '开发者模式已关闭'}]})
        self.assertFalse(w.state['done'])
        self.assertFalse(w.state['wired'])
        self.assertEqual(w.state['step'], 2)
        self.assertEqual(w.state['error'], '开发者模式已关闭')
        self.assertFalse(w.state['busy'])
        self.assertIn('-check', run.call_args.args[0])
        self.assertNotIn('-image', run.call_args.args[0])
        w.setup.assert_not_called()
        w.read_processes.assert_not_called()

    def test_pairing_and_image_failures_return_to_matching_step(self):
        for name, step in [('pairing', 1), ('developer_image', 3), ('device', 0)]:
            with self.subTest(name=name):
                w = self.make()
                self.run_check(w, {'ready': False, 'steps': [
                    {'name': name, 'status': 'failed', 'message': name}]})
                self.assertEqual(w.state['step'], step)
                self.assertFalse(w.state['done'])
                self.assertFalse(w.state['wired'])

    def test_success_requires_current_process_query(self):
        w = self.make()
        self.run_check(w, {'ready': True})
        w.read_processes.assert_called_once_with('test-phone')
        self.assertTrue(w.state['done'])
        self.assertTrue(w.state['wired'])
        self.assertFalse(w.state['error'])

    def test_unplugged_phone_revokes_success(self):
        w = self.make()
        w.usb.return_value = []
        w.action('recheck')
        w.worker.join(timeout=2)
        self.assertFalse(w.state['done'])
        self.assertFalse(w.state['wired'])
        self.assertEqual(w.state['step'], 0)
        self.assertTrue(w.state['error'])

    def test_busy_check_does_not_start_concurrent_worker(self):
        w = self.make()
        w.state.update(busy=True)
        w.start_worker = Mock()
        w.action('recheck')
        w.start_worker.assert_not_called()

    def test_wireless_recheck_uses_current_connection_without_pairing(self):
        w = self.make()
        w.state.update(connection='wireless')
        w.usb.return_value = []
        with patch.object(wizard, 'command') as command:
            w.action('recheck')
            w.worker.join(timeout=2)
        command.assert_not_called()
        w.read_processes.assert_called_once()
        self.assertTrue(w.state['done'])
        self.assertFalse(w.state['wired'])

    def test_http_recheck_accepts_completed_wizard(self):
        w = self.make()
        report = {'ready': False, 'steps': [
            {'name': 'developer_mode', 'status': 'failed', 'message': '开发者模式已关闭'}]}
        with wizard.ThreadingHTTPServer(('127.0.0.1', 0), wizard.handlers(w, False)) as server:
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                url = f'http://127.0.0.1:{server.server_port}'
                request = urllib.request.Request(url + '/action',
                    data=json.dumps({'action': 'recheck'}).encode(),
                    headers={'Origin': url, 'Content-Type': 'application/json'})
                with patch.object(wizard.subprocess, 'run', return_value=Mock(
                        returncode=1, stdout=json.dumps(report), stderr='')):
                    with urllib.request.urlopen(request, timeout=2) as response:
                        self.assertEqual(response.status, 200)
                    w.worker.join(timeout=2)
                with urllib.request.urlopen(url + '/state', timeout=2) as response:
                    state = json.load(response)
                self.assertFalse(state['done'])
                self.assertEqual(state['step'], 2)
            finally:
                server.shutdown()
                thread.join(timeout=2)


class RecheckPageTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'), 'Node is required for page behavior test')
    def test_page_load_and_button_recheck_and_show_failure(self):
        script = r"""
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const nodes=new Map(),requests=[];
function node(){return {value:'',textContent:'',dataset:{},hidden:false,
  setAttribute(){},replaceChildren(){},append(){}};}
const context={document:{getElementById(id){if(!nodes.has(id))nodes.set(id,node());return nodes.get(id)},
  createElement:node},Option:function(){return node()},
  navigator:{clipboard:{writeText(){}}},setTimeout,clearTimeout,
  fetch:async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true}},
  EventSource:function(){context.events=this}};
vm.createContext(context);
const html=fs.readFileSync(process.argv[1],'utf8');
vm.runInContext(html.split('<script>')[1].split('</script>')[0],context);
const ready={platform:'ios',devices:[],steps:['USB','信任','开发者模式','镜像','验证'],
  step:4,done:true,wired:true,pcReady:true,busy:false,windows:false,connection:'usb',history:[]};
context.events.onmessage({data:JSON.stringify(ready)});
assert.equal(requests.length,1);
assert.equal(requests[0].action,'recheck');
assert.equal(nodes.get('recheck').disabled,true);
context.events.onmessage({data:JSON.stringify({...ready,step:2,done:false,wired:false,
  error:'开发者模式已关闭',message:'重新检测失败'})});
assert.equal(requests.length,1);
assert.equal(nodes.get('heading').textContent,'开发者模式');
assert.equal(nodes.get('error').textContent,'开发者模式已关闭');
assert.equal(nodes.get('retry').hidden,true); // no selected device in this fixture
assert.equal(nodes.get('recheck').disabled,false);
nodes.get('recheck').onclick();
assert.equal(requests.length,2);
assert.equal(requests[1].action,'recheck');
context.events.onmessage({data:JSON.stringify({...ready,udid:'test-phone'})});
assert.equal(nodes.get('recheck').hidden,false);
assert.equal(nodes.get('retry').hidden,true);
context.events.onmessage({data:JSON.stringify({...ready,udid:'test-phone',done:false,wired:false,
  step:2,error:'开发者模式已关闭'})});
assert.equal(nodes.get('recheck').hidden,true);
assert.equal(nodes.get('retry').hidden,false);

"""
        result = subprocess.run(['node', '-e', script, str(path.with_name('index.html'))],
                                capture_output=True, text=True, timeout=5)
        self.assertEqual(result.returncode, 0, result.stderr)


class BackgroundWizardTests(unittest.TestCase):
    @unittest.skipIf(sys.platform == 'win32', 'POSIX process-session integration test')
    def test_service_survives_launcher_exit(self):
        # Run a separate launcher so the HTTP child must outlive its actual parent.
        child = ("from http.server import HTTPServer, SimpleHTTPRequestHandler; "
                 "s=HTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler); "
                 "print('设备调试向导 http://127.0.0.1:%d/'%s.server_port,flush=True); "
                 "s.serve_forever()")
        launcher = ("import importlib.util,sys,types; from pathlib import Path; "
                    "sys.modules['qrcode']=types.ModuleType('qrcode'); "
                    "spec=importlib.util.spec_from_file_location('wizard',sys.argv[1]); "
                    "m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m); "
                    "m.start_background([sys.executable,'-c',sys.argv[3]],Path(sys.argv[2]))")
        with tempfile.TemporaryDirectory() as directory:
            pid = None
            try:
                result = subprocess.run([sys.executable, '-c', launcher, str(path), directory, child],
                                        capture_output=True, text=True, timeout=10)
                self.assertEqual(result.returncode, 0, result.stderr)
                pid = int(re.search(r'PID (\d+)', result.stdout)[1])
                url = re.search(r'http://127.0.0.1:\d+/', result.stdout)[0]
                self.assertEqual(os.getsid(pid), pid)
                with urllib.request.urlopen(url, timeout=2) as response:
                    self.assertEqual(response.status, 200)
                self.assertIn('停止', result.stdout)
                self.assertTrue((Path(directory) / '.device-wizard/wizard.log').is_file())
            finally:
                if pid is not None:
                    os.kill(pid, signal.SIGTERM)

    def test_failed_child_reports_log(self):
        with tempfile.TemporaryDirectory() as directory:
            with self.assertRaisesRegex(RuntimeError, '启动失败.*日志'):
                wizard.start_background([sys.executable, '-c',
                                         "import sys; print('startup broke',flush=True); sys.exit(2)"],
                                        Path(directory))


if __name__ == '__main__':
    unittest.main()
