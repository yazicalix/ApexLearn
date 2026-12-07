import os,tempfile,time,unittest
from app import app,db,init_db,ph,digest,COOKIE
class SecurityTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();app.config.update(TESTING=True,DATABASE=os.path.join(self.tmp.name,'test.db'),COOKIE_SECURE=True,SESSION_IDLE=1800,SESSION_ABSOLUTE=28800)
  with app.app_context():
   init_db();h=ph.hash('very secure passphrase');db().executemany('INSERT INTO users VALUES(?,?,?,?,?,1)', [('a','admin','Admin','admin',h),('t','teach','Teacher','teacher',h),('s1','student1','Student 1','student',h),('s2','student2','Student 2','student',h)])
   db().executemany('INSERT INTO courses VALUES(?,?,?)',[('c1','First','Private one'),('c2','Second','Private two')]);db().execute('INSERT INTO teacher_courses VALUES(?,?)',('t','c1'));db().executemany('INSERT INTO enrollments VALUES(?,?,?,?)',[('s1','c1',1,0),('s1','c2',0,0),('s2','c2',1,0)]);db().commit()
  self.c=app.test_client()
 def tearDown(self):self.tmp.cleanup()
 def login(self,u):
  r=self.c.post('/api/login',json={'username':u,'password':'very secure passphrase'});self.assertEqual(r.status_code,200);return r.json['csrf_token']
 def test_anonymous_and_student_isolation(self):
  self.assertEqual(self.c.get('/api/courses/c1').status_code,401);self.login('student1');self.assertEqual(self.c.get('/api/courses/c1').json['course']['content'],'Private one');self.assertEqual(self.c.get('/api/courses/c2').status_code,403);self.assertEqual(self.c.get('/api/students/s2/courses').status_code,403);self.assertEqual(self.c.get('/api/admin/access-log').status_code,403)
  with app.app_context():db().execute("UPDATE enrollments SET blocked=1 WHERE student_id='s1' AND course_id='c1'");db().commit()
  self.assertEqual(self.c.get('/api/courses/c1').status_code,403)
 def test_teacher_scope_and_admin_only(self):
  self.login('teach');self.assertEqual(self.c.get('/api/courses/c1').status_code,200);self.assertEqual(self.c.get('/api/courses/c2').status_code,403);self.assertEqual(self.c.get('/api/students/s2/courses').status_code,403);self.assertEqual(self.c.get('/api/admin/access-log').status_code,403)
 def test_csrf_logout_and_replay(self):
  csrf=self.login('admin');self.assertEqual(self.c.post('/api/admin/courses',json={'title':'New'}).status_code,403);self.assertEqual(self.c.post('/api/admin/courses',headers={'X-CSRF-Token':csrf},json={'title':'New'}).status_code,201);cookie=self.c.get_cookie(COOKIE).value;self.assertEqual(self.c.post('/api/logout',headers={'X-CSRF-Token':csrf}).status_code,200);self.c.set_cookie(COOKIE,cookie);self.assertEqual(self.c.get('/api/session').status_code,401)
 def test_session_expiration(self):
  self.login('student1');token=self.c.get_cookie(COOKIE).value
  with app.app_context():db().execute('UPDATE sessions SET expires=? WHERE token_hash=?',(int(time.time())-1,digest(token)));db().commit()
  self.assertEqual(self.c.get('/api/courses/c1').status_code,401)
 def test_audit_and_cookie(self):
  r=self.c.post('/api/login',json={'username':'admin','password':'very secure passphrase'});cookie=r.headers['Set-Cookie'];self.assertIn('HttpOnly',cookie);self.assertIn('Secure',cookie);self.assertIn('SameSite=Strict',cookie);self.assertEqual(self.c.get('/api/admin/access-log').status_code,200)
  with app.app_context():self.assertNotIn('very secure passphrase',str([dict(x) for x in db().execute('SELECT * FROM access_log')]))
if __name__=='__main__':unittest.main()
