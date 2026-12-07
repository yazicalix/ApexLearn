"""ApexLearn security foundation. Standalone API; legacy offline UI is not secure or integrated."""
import hashlib, os, secrets, sqlite3, time
from functools import wraps
from flask import Flask, request, jsonify, g
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, InvalidHashError

app = Flask(__name__)
app.config.update(DATABASE=os.environ.get('APEX_DB', 'apex-secure.sqlite3'), COOKIE_SECURE=True,
                  SESSION_IDLE=1800, SESSION_ABSOLUTE=28800, MAX_CONTENT_LENGTH=2_000_000)
ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2)
COOKIE='apex_session'

def db():
    if 'db' not in g:
        g.db=sqlite3.connect(app.config['DATABASE'], timeout=10)
        g.db.row_factory=sqlite3.Row
        g.db.execute('PRAGMA foreign_keys=ON')
    return g.db

@app.teardown_appcontext
def close_db(_):
    conn=g.pop('db',None)
    if conn: conn.close()

def init_db():
    db().executescript('''
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL COLLATE NOCASE, name TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','teacher','student')), password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), csrf_hash TEXT NOT NULL, created INTEGER NOT NULL, last_seen INTEGER NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS courses(id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '');
    CREATE TABLE IF NOT EXISTS teacher_courses(teacher_id TEXT NOT NULL REFERENCES users(id), course_id TEXT NOT NULL REFERENCES courses(id), PRIMARY KEY(teacher_id,course_id));
    CREATE TABLE IF NOT EXISTS enrollments(student_id TEXT NOT NULL REFERENCES users(id), course_id TEXT NOT NULL REFERENCES courses(id), approved INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(student_id,course_id));
    CREATE TABLE IF NOT EXISTS access_log(id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor_id TEXT, action TEXT NOT NULL, outcome TEXT NOT NULL, resource TEXT, ip TEXT);
    CREATE TABLE IF NOT EXISTS login_attempts(username TEXT NOT NULL, ip TEXT NOT NULL, at INTEGER NOT NULL);
    '''); db().commit()

def stamp(): return int(time.time())
def digest(s): return hashlib.sha256(s.encode()).hexdigest()
def log(action,outcome,resource=''):
    db().execute('INSERT INTO access_log(at,actor_id,action,outcome,resource,ip) VALUES(?,?,?,?,?,?)',
                 (stamp(),getattr(g,'user',{}).get('id'),action,outcome,str(resource)[:200],request.remote_addr or ''))
    db().commit()
def deny():
    log('access','denied',request.path)
    return jsonify(error='Access denied'),403

def authenticated(fn):
    @wraps(fn)
    def wrapper(*args,**kwargs):
        token=request.cookies.get(COOKIE,'')
        if not token or len(token)>256:
            log('session','denied',request.path); return jsonify(error='Authentication required'),401
        now=stamp()
        row=db().execute('SELECT s.*,u.username,u.name,u.role,u.active FROM sessions s JOIN users u ON s.user_id=u.id WHERE token_hash=?',(digest(token),)).fetchone()
        if not row or not row['active'] or row['expires']<=now or row['last_seen']+app.config['SESSION_IDLE']<=now:
            if row: db().execute('DELETE FROM sessions WHERE token_hash=?',(row['token_hash'],));db().commit()
            log('session','denied',request.path);return jsonify(error='Authentication required or session expired'),401
        g.user={'id':row['user_id'],'username':row['username'],'name':row['name'],'role':row['role']}
        g.session=dict(row)
        if request.method not in ('GET','HEAD','OPTIONS'):
            csrf=request.headers.get('X-CSRF-Token','')
            if not csrf or not secrets.compare_digest(digest(csrf),row['csrf_hash']): return deny()
        db().execute('UPDATE sessions SET last_seen=? WHERE token_hash=?',(now,row['token_hash']));db().commit()
        return fn(*args,**kwargs)
    return wrapper

def roles(*allowed):
    def decorate(fn):
        @authenticated
        @wraps(fn)
        def inner(*args,**kwargs):
            if g.user['role'] not in allowed: return deny()
            return fn(*args,**kwargs)
        return inner
    return decorate

def course_access(course_id):
    role=g.user['role'];uid=g.user['id']
    if role=='admin':return True
    if role=='teacher':return bool(db().execute('SELECT 1 FROM teacher_courses WHERE teacher_id=? AND course_id=?',(uid,course_id)).fetchone())
    return bool(db().execute('SELECT 1 FROM enrollments WHERE student_id=? AND course_id=? AND approved=1 AND blocked=0',(uid,course_id)).fetchone())

def obj():
    data=request.get_json(silent=True)
    return data if isinstance(data,dict) else {}
def new_id(): return secrets.token_urlsafe(18)

@app.after_request
def headers(response):
    response.headers['Cache-Control']='no-store'
    response.headers['X-Content-Type-Options']='nosniff'
    response.headers['Referrer-Policy']='no-referrer'
    return response

@app.post('/api/login')
def login():
    data=obj();username=str(data.get('username','')).strip()[:100];password=data.get('password','')
    if not isinstance(password,str) or len(password)>1024:return jsonify(error='Invalid credentials'),401
    ip=request.remote_addr or '';now=stamp();db().execute('DELETE FROM login_attempts WHERE at<?',(now-900,));db().commit()
    count=db().execute('SELECT COUNT(*) FROM login_attempts WHERE at>? AND (username=? OR ip=?)',(now-900,username,ip)).fetchone()[0]
    if count>=10:log('login','rate_limited');return jsonify(error='Too many attempts; try later'),429
    row=db().execute('SELECT * FROM users WHERE username=? COLLATE NOCASE',(username,)).fetchone()
    ok=False
    if row and row['active']:
        try:ok=ph.verify(row['password_hash'],password)
        except (VerifyMismatchError,InvalidHashError):pass
    if not ok:
        db().execute('INSERT INTO login_attempts VALUES(?,?,?)',(username,ip,now));db().commit();log('login','denied');return jsonify(error='Invalid credentials'),401
    token=secrets.token_urlsafe(32);csrf=secrets.token_urlsafe(32)
    db().execute('INSERT INTO sessions VALUES(?,?,?,?,?,?)',(digest(token),row['id'],digest(csrf),now,now,now+app.config['SESSION_ABSOLUTE']));db().commit()
    g.user={'id':row['id'],'role':row['role']};log('login','allowed')
    r=jsonify(user={'id':row['id'],'name':row['name'],'role':row['role']},csrf_token=csrf)
    r.set_cookie(COOKIE,token,secure=app.config['COOKIE_SECURE'],httponly=True,samesite='Strict',path='/',max_age=app.config['SESSION_ABSOLUTE']);return r

@app.get('/api/session')
@authenticated
def session(): return jsonify(user=g.user,expires_at=g.session['expires'])

@app.post('/api/logout')
@authenticated
def logout():
    db().execute('DELETE FROM sessions WHERE token_hash=?',(g.session['token_hash'],));db().commit();log('logout','allowed');r=jsonify(ok=True);r.delete_cookie(COOKIE,path='/',secure=app.config['COOKIE_SECURE'],httponly=True,samesite='Strict');return r

@app.get('/api/courses')
@authenticated
def courses():
    role=g.user['role'];uid=g.user['id']
    if role=='admin':rows=db().execute('SELECT id,title FROM courses').fetchall()
    elif role=='teacher':rows=db().execute('SELECT c.id,c.title FROM courses c JOIN teacher_courses t ON t.course_id=c.id WHERE t.teacher_id=?',(uid,)).fetchall()
    else:rows=db().execute('SELECT c.id,c.title FROM courses c JOIN enrollments e ON e.course_id=c.id WHERE e.student_id=? AND e.approved=1 AND e.blocked=0',(uid,)).fetchall()
    return jsonify(courses=[dict(r) for r in rows])

@app.get('/api/courses/<course_id>')
@authenticated
def course(course_id):
    if not course_access(course_id):return deny()
    row=db().execute('SELECT id,title,content FROM courses WHERE id=?',(course_id,)).fetchone()
    if not row:return jsonify(error='Not found'),404
    log('course_read','allowed',course_id);return jsonify(course=dict(row))

@app.get('/api/students/<student_id>/courses')
@authenticated
def student_courses(student_id):
    role=g.user['role'];uid=g.user['id']
    if role=='student' and student_id!=uid:return deny()
    if role=='teacher':
        rows=db().execute('SELECT c.id,c.title,e.approved,e.blocked FROM enrollments e JOIN courses c ON c.id=e.course_id JOIN teacher_courses t ON t.course_id=c.id WHERE e.student_id=? AND t.teacher_id=?',(student_id,uid)).fetchall()
        if not rows:return deny()
    elif role=='admin':rows=db().execute('SELECT c.id,c.title,e.approved,e.blocked FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.student_id=?',(student_id,)).fetchall()
    else:rows=db().execute('SELECT c.id,c.title,e.approved,e.blocked FROM enrollments e JOIN courses c ON c.id=e.course_id WHERE e.student_id=? AND e.approved=1 AND e.blocked=0',(uid,)).fetchall()
    log('student_read','allowed',student_id);return jsonify(courses=[dict(r) for r in rows])

@app.post('/api/admin/users')
@roles('admin')
def create_user():
    d=obj();username=str(d.get('username','')).strip();name=str(d.get('name','')).strip();role=d.get('role');pw=d.get('password')
    if not (1<=len(username)<=80 and 1<=len(name)<=120 and role in ('admin','teacher','student') and isinstance(pw,str) and 12<=len(pw)<=256):return jsonify(error='Invalid user details; password must be 12–256 characters'),400
    uid=new_id()
    try:db().execute('INSERT INTO users(id,username,name,role,password_hash) VALUES(?,?,?,?,?)',(uid,username,name,role,ph.hash(pw)));db().commit()
    except sqlite3.IntegrityError:return jsonify(error='Username already exists'),409
    log('user_create','allowed',uid);return jsonify(id=uid),201

@app.post('/api/admin/courses')
@roles('admin')
def create_course():
    d=obj();title=str(d.get('title','')).strip();content=d.get('content','')
    if not title or len(title)>200 or not isinstance(content,str) or len(content)>1000000:return jsonify(error='Invalid course'),400
    cid=new_id();db().execute('INSERT INTO courses VALUES(?,?,?)',(cid,title,content));db().commit();log('course_create','allowed',cid);return jsonify(id=cid),201

@app.put('/api/admin/courses/<course_id>/teachers/<teacher_id>')
@roles('admin')
def assign_teacher(course_id,teacher_id):
    u=db().execute("SELECT id FROM users WHERE id=? AND role='teacher' AND active=1",(teacher_id,)).fetchone();c=db().execute('SELECT id FROM courses WHERE id=?',(course_id,)).fetchone()
    if not u or not c:return jsonify(error='Not found'),404
    db().execute('INSERT OR IGNORE INTO teacher_courses VALUES(?,?)',(teacher_id,course_id));db().commit();log('teacher_assign','allowed',course_id);return jsonify(ok=True)

@app.put('/api/admin/courses/<course_id>/students/<student_id>')
@roles('admin')
def enroll(course_id,student_id):
    u=db().execute("SELECT id FROM users WHERE id=? AND role='student' AND active=1",(student_id,)).fetchone();c=db().execute('SELECT id FROM courses WHERE id=?',(course_id,)).fetchone();d=obj()
    if not u or not c:return jsonify(error='Not found'),404
    if not isinstance(d.get('approved'),bool) or not isinstance(d.get('blocked'),bool):return jsonify(error='approved and blocked must be booleans'),400
    db().execute('INSERT INTO enrollments VALUES(?,?,?,?) ON CONFLICT(student_id,course_id) DO UPDATE SET approved=excluded.approved,blocked=excluded.blocked',(student_id,course_id,int(d['approved']),int(d['blocked'])));db().commit();log('enrollment_update','allowed',course_id);return jsonify(ok=True)

@app.get('/api/admin/access-log')
@roles('admin')
def access_log():
    rows=db().execute('SELECT at,actor_id,action,outcome,resource,ip FROM access_log ORDER BY id DESC LIMIT 500').fetchall();return jsonify(events=[dict(x) for x in rows])

@app.cli.command('init-db')
def init_cmd(): init_db();print('Database initialized.')

@app.cli.command('create-admin')
def admin_cmd():
    username=os.environ.get('APEX_ADMIN_USER','').strip();password=os.environ.get('APEX_ADMIN_PASSWORD','')
    if not username or len(password)<12:raise SystemExit('Set APEX_ADMIN_USER and APEX_ADMIN_PASSWORD (12+ characters).')
    init_db()
    if db().execute("SELECT 1 FROM users WHERE role='admin'").fetchone():raise SystemExit('Admin already exists; bootstrap disabled.')
    db().execute('INSERT INTO users VALUES(?,?,?,?,?,1)',(new_id(),username,'Administrator','admin',ph.hash(password)));db().commit();print('Admin created. Unset the password environment variable.')
