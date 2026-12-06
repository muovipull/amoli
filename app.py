import json
import os
import random
import sqlite3
import urllib.error
import urllib.request
import uuid
from flask import (
    Flask, render_template, request, redirect,
    url_for, session, jsonify, g
)
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename

try:
    from llama_cpp import Llama
except ImportError:
    Llama = None

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'anatomia_super_secret_key_change_in_production')
DATABASE = 'data.db'
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin')
UPLOAD_FOLDER = os.path.join(app.root_path, 'static', 'uploads')
ALLOWED_EXTENSIONS = {'png', 'jpg', 'jpeg', 'gif', 'webp'}

GEMINI_API_KEY = os.environ.get('GEMINI_API_KEY', '')
GEMINI_MODEL = os.environ.get('GEMINI_MODEL', 'gemini-2.5-flash')

LOCAL_AI_MODEL = os.environ.get('LOCAL_AI_MODEL', '')
_local_llm = None

os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def get_local_llm():
    global _local_llm
    if _local_llm is not None:
        return _local_llm
    if Llama is not None and LOCAL_AI_MODEL and os.path.exists(LOCAL_AI_MODEL):
        threads = min(4, os.cpu_count() or 2)
        _local_llm = Llama(
            model_path=LOCAL_AI_MODEL,
            n_ctx=1024,
            n_threads=threads,
            n_batch=128,
            verbose=False
        )
    return _local_llm


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def get_db():
    db = getattr(g, '_database', None)
    if db is None:
        db = g._database = sqlite3.connect(DATABASE)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON;")
    return db


@app.teardown_appcontext
def close_connection(exception):
    db = getattr(g, '_database', None)
    if db is not None:
        db.close()


def ensure_schema_updates(db):
    cols = [row['name'] for row in db.execute("PRAGMA table_info(questions);").fetchall()]
    if 'image_url' not in cols:
        db.execute("ALTER TABLE questions ADD COLUMN image_url TEXT DEFAULT '';")
        db.commit()


def get_current_user():
    if 'user_id' not in session:
        return None
    db = get_db()
    user = db.execute('SELECT * FROM users WHERE id = ?', (session['user_id'],)).fetchone()
    return dict(user) if user else None


def init_db():
    with app.app_context():
        db = get_db()
        db.executescript('''
            DROP TABLE IF EXISTS follows;
            DROP TABLE IF EXISTS questions;
            DROP TABLE IF EXISTS lessons;
            DROP TABLE IF EXISTS units;
            DROP TABLE IF EXISTS sections;
            DROP TABLE IF EXISTS users;

            CREATE TABLE users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                xp INTEGER DEFAULT 0,
                streak INTEGER DEFAULT 1,
                gems INTEGER DEFAULT 100,
                history_data TEXT DEFAULT '10,20,15,30,25,50,20'
            );

            CREATE TABLE sections (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                sort_order INTEGER DEFAULT 0
            );

            CREATE TABLE units (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                section_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                sort_order INTEGER DEFAULT 0,
                FOREIGN KEY (section_id) REFERENCES sections (id) ON DELETE CASCADE
            );

            CREATE TABLE lessons (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                unit_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                sort_order INTEGER DEFAULT 0,
                FOREIGN KEY (unit_id) REFERENCES units (id) ON DELETE CASCADE
            );

            CREATE TABLE questions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lesson_id INTEGER NOT NULL,
                type TEXT NOT NULL,
                prompt TEXT NOT NULL,
                answer TEXT NOT NULL,
                choices TEXT,
                image_url TEXT DEFAULT '',
                FOREIGN KEY (lesson_id) REFERENCES lessons (id) ON DELETE CASCADE
            );

            CREATE TABLE follows (
                follower_id INTEGER NOT NULL,
                followed_id INTEGER NOT NULL,
                PRIMARY KEY (follower_id, followed_id),
                FOREIGN KEY (follower_id) REFERENCES users (id) ON DELETE CASCADE,
                FOREIGN KEY (followed_id) REFERENCES users (id) ON DELETE CASCADE
            );

            INSERT INTO sections (title, sort_order) VALUES ('Osa 1: Anatomian perusteet', 1);
            INSERT INTO sections (title, sort_order) VALUES ('Osa 2: Sisäelimet ja elimistöt', 2);

            INSERT INTO units (section_id, title, description, sort_order)
            VALUES (1, 'Yksikkö 1: Tuki- ja liikuntaelimistö', 'Keskeiset luut, nivelrakenteet ja anatomiset suunnat', 1);

            INSERT INTO units (section_id, title, description, sort_order)
            VALUES (2, 'Yksikkö 2: Verenkierto ja hengitys', 'Sydämen lokerot, valtimot ja hengitystiet', 1);

            INSERT INTO lessons (unit_id, title, sort_order)
            VALUES (1, 'Oppitunti 1: Luuston perusluut', 1);

            INSERT INTO lessons (unit_id, title, sort_order)
            VALUES (2, 'Oppitunti 2: Sydän ja keuhkot', 1);

            INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
            VALUES (1, 'choice', 'Mikä luu on ihmisen reisiluu latinaksi?', 'Femur', 'Tibia,Humerus,Radius', '');

            INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
            VALUES (1, 'truefalse', 'Väittämä: Solisluu (clavicula) on osa yläraajan vyöluustoa.', 'Totta', '', '');

            INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
            VALUES (1, 'matching', 'Yhdistä luu ja sen latinankielinen nimi', 'Femur=Reisiluu, Tibia=Sääriluu, Humerus=Olkaluu', '', '');

            INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
            VALUES (1, 'wordbank', 'Muodosta lause: Olkaluu on olkavarren luu', 'Olkaluu on olkavarren luu', 'reisiluun, sääriluu, lantion', '');

            INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
            VALUES (1, 'input', 'Mikä on sääriluun latinankielinen nimitys?', 'Tibia', '', '');

            INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
            VALUES (2, 'choice', 'Mikä suoni tuo hapekasta verta keuhkoista sydämeen?', 'Keuhkolaskimo', 'Keuhkovaltimo,Aortta,Yläonttolaskimo', '');

            INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
            VALUES (2, 'input', 'Mikä on kehon suurin valtimo?', 'Aortta', '', '');
        ''')
        db.commit()


def login_required(f):
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('login'))
        user = get_current_user()
        if not user:
            session.clear()
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    decorated_function.__name__ = f.__name__
    return decorated_function


@app.route('/register', methods=['GET', 'POST'])
def register():
    if request.method == 'POST':
        username = request.form['username'].strip()
        password = request.form['password']
        if not username or not password:
            return render_template('register.html', error="Täytä sekä käyttäjänimi että salasana.")

        db = get_db()
        hashed = generate_password_hash(password)
        try:
            db.execute(
                'INSERT INTO users (username, password_hash) VALUES (?, ?)',
                (username, hashed)
            )
            db.commit()
            return redirect(url_for('login'))
        except sqlite3.IntegrityError:
            return render_template('register.html', error="Käyttäjänimi on jo käytössä.")

    return render_template('register.html')


@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form['username'].strip()
        password = request.form['password']
        db = get_db()
        user = db.execute('SELECT * FROM users WHERE username = ?', (username,)).fetchone()

        if user and check_password_hash(user['password_hash'], password):
            session['user_id'] = user['id']
            session['username'] = user['username']
            return redirect(url_for('index'))
        return render_template('login.html', error="Virheellinen käyttäjänimi tai salasana.")

    return render_template('login.html')


@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('login'))


@app.route('/')
@login_required
def index():
    user = get_current_user()
    db = get_db()

    sections = db.execute('SELECT * FROM sections ORDER BY sort_order ASC, id ASC').fetchall()
    sections_data = []

    for sec in sections:
        units = db.execute(
            'SELECT * FROM units WHERE section_id = ? ORDER BY sort_order ASC, id ASC',
            (sec['id'],)
        ).fetchall()
        units_data = []
        for u in units:
            lessons = db.execute(
                'SELECT * FROM lessons WHERE unit_id = ? ORDER BY sort_order ASC, id ASC',
                (u['id'],)
            ).fetchall()
            units_data.append({
                'id': u['id'],
                'title': u['title'],
                'description': u['description'],
                'lessons': [dict(l) for l in lessons]
            })
        sections_data.append({
            'id': sec['id'],
            'title': sec['title'],
            'units': units_data
        })

    return render_template('index.html', user=user, sections=sections_data)


@app.route('/builder/', methods=['GET', 'POST'])
@login_required
def builder():
    user = get_current_user()

    if request.method == 'POST' and not session.get('is_admin'):
        password = request.form.get('admin_password', '')
        if password == ADMIN_PASSWORD:
            session['is_admin'] = True
            return redirect(url_for('builder'))
        return render_template('admin_login.html', user=user, error="Virheellinen järjestelmävalvojan salasana!")

    if not session.get('is_admin'):
        return render_template('admin_login.html', user=user)

    db = get_db()
    ensure_schema_updates(db)

    sections = db.execute('SELECT * FROM sections ORDER BY sort_order ASC, id ASC').fetchall()
    units = db.execute('''
        SELECT u.*, s.title AS section_title
        FROM units u
        JOIN sections s ON u.section_id = s.id
        ORDER BY u.sort_order ASC, u.id ASC
    ''').fetchall()
    lessons = db.execute('''
        SELECT l.*, u.title AS unit_title
        FROM lessons l
        JOIN units u ON l.unit_id = u.id
        ORDER BY l.sort_order ASC, l.id ASC
    ''').fetchall()
    questions = db.execute('''
        SELECT q.*, l.title AS lesson_title
        FROM questions q
        JOIN lessons l ON q.lesson_id = l.id
        ORDER BY q.id DESC
    ''').fetchall()

    return render_template(
        'builder.html',
        user=user,
        sections=[dict(s) for s in sections],
        units=[dict(u) for u in units],
        lessons=[dict(l) for l in lessons],
        questions=[dict(q) for q in questions],
        gemini_configured=bool(os.environ.get('GEMINI_API_KEY', GEMINI_API_KEY).strip())
    )


@app.route('/admin/logout')
@login_required
def admin_logout():
    session.pop('is_admin', None)
    return redirect(url_for('index'))


@app.route('/practice')
@login_required
def practice():
    user = get_current_user()
    return render_template('practice.html', user=user)


@app.route('/friends')
@login_required
def friends():
    user = get_current_user()
    db = get_db()
    current_id = user['id']

    following = db.execute('''
        SELECT u.id, u.username, u.xp, u.streak
        FROM follows f
        JOIN users u ON f.followed_id = u.id
        WHERE f.follower_id = ?
    ''', (current_id,)).fetchall()

    all_users = db.execute(
        'SELECT id, username, xp FROM users WHERE id != ? ORDER BY xp DESC',
        (current_id,)
    ).fetchall()

    return render_template(
        'friends.html',
        user=user,
        following=[dict(f) for f in following],
        all_users=[dict(u) for u in all_users]
    )


@app.route('/profile/<int:user_id>')
@login_required
def profile(user_id):
    session_user = get_current_user()
    db = get_db()

    current_row = db.execute(
        'SELECT id, username, xp, streak, gems, history_data FROM users WHERE id = ?',
        (session_user['id'],)
    ).fetchone()
    target_row = db.execute(
        'SELECT id, username, xp, streak, gems, history_data FROM users WHERE id = ?',
        (user_id,)
    ).fetchone()

    if not target_row or not current_row:
        return redirect(url_for('index'))

    return render_template(
        'profile.html',
        user=dict(current_row),
        target_user=dict(target_row),
        current_user=dict(current_row)
    )


@app.route('/api/generate_gemini_questions', methods=['POST'])
@login_required
def generate_gemini_questions():
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403

    api_key = os.environ.get('GEMINI_API_KEY', GEMINI_API_KEY).strip()
    if not api_key:
        return jsonify({
            'success': False,
            'error': 'GEMINI_API_KEY puuttuu. Aseta ympäristömuuttuja GEMINI_API_KEY ennen generointia.'
        }), 400

    data = request.json or {}
    topic = (data.get('topic') or '').strip()
    q_type = (data.get('type') or 'choice').strip()
    count = max(1, min(25, int(data.get('count') or 5)))
    notes = (data.get('notes') or '').strip()

    if not topic:
        return jsonify({'success': False, 'error': 'Syötä aihe (esim. Sydämen läpät ja lokerot).'}), 400

    allowed_types = {'choice', 'truefalse', 'matching', 'wordbank', 'input'}
    if q_type not in allowed_types:
        q_type = 'choice'

    system_instruction = (
        "Olet anatomian opettaja ja tehtäväsuunnittelija. Luo tehtäviä suomeksi. "
        "Palauta VAIN validia JSON-arrayta ilman markdown-koodilohkoja tai lisätekstiä. "
        "Jokaisen alkion avaimet ovat: type, prompt, answer, choices. "
        "Säännöt tehtävätyypeittäin:\n"
        "- choice: type='choice', prompt=kysymys, answer=oikea vastaus, choices=3 väärää vaihtoehtoa pilkulla erotettuna (esim. 'A,B,C').\n"
        "- truefalse: type='truefalse', prompt=väittämä, answer='Totta' tai 'Epätosi', choices=''.\n"
        "- matching: type='matching', prompt=ohje, answer='Termi1=Selitys1, Termi2=Selitys2, Termi3=Selitys3', choices=''.\n"
        "- wordbank: type='wordbank', prompt=ohje, answer=kokonainen suomenkielinen lause, choices=2-3 harhautussanaa pilkulla erotettuna.\n"
        "- input: type='input', prompt=kysymys, answer=lyhyt täsmällinen vastaus, choices=''."
    )

    user_prompt = (
        f"Luo tarkalleen {count} erilaista tyyppiä '{q_type}' olevaa anatomiatehtävää aiheesta: {topic}.\n"
        f"Varmista, että kaikki {count} tehtävää ovat sisällöltään vaihtelevia ilman toistoa.\n"
        f"Lisäohjeet: {notes if notes else 'Selkeä opiskelutaso, sisällytä tarvittaessa latinankielinen termi.'}"
    )

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={api_key}"
    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.6,
            "maxOutputTokens": 4096,
            "responseMimeType": "application/json"
        }
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST'
    )

    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            body = json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        err_msg = e.read().decode('utf-8', errors='ignore')
        return jsonify({'success': False, 'error': f'Gemini API -virhe ({e.code}): {err_msg[:200]}'}), 502
    except Exception as e:
        return jsonify({'success': False, 'error': f'Yhteysvirhe Gemini API:hin: {e}'}), 502

    try:
        raw_text = body['candidates'][0]['content']['parts'][0]['text'].strip()
        if raw_text.startswith('```'):
            raw_text = raw_text.strip('`')
            if raw_text.lower().startswith('json'):
                raw_text = raw_text[4:].strip()
        parsed = json.loads(raw_text)
        if not isinstance(parsed, list):
            return jsonify({'success': False, 'error': 'Gemini palautti odottamattoman muodon.'}), 500
    except Exception:
        return jsonify({'success': False, 'error': 'Gemini-vastauksen JSON-jäsennys epäonnistui.'}), 500

    cleaned = []
    for item in parsed[:count]:
        if not isinstance(item, dict):
            continue
        prompt = str(item.get('prompt') or '').strip()
        answer = str(item.get('answer') or '').strip()
        choices = str(item.get('choices') or '').strip()
        item_type = str(item.get('type') or q_type).strip()
        if item_type not in allowed_types:
            item_type = q_type
        if item_type == 'truefalse' and answer not in ('Totta', 'Epätosi'):
            answer = 'Totta' if 'totta' in answer.lower() else 'Epätosi'
        if prompt and answer:
            cleaned.append({
                'type': item_type,
                'prompt': prompt,
                'answer': answer,
                'choices': choices
            })

    if not cleaned:
        return jsonify({'success': False, 'error': 'Kelvollisia tehtäviä ei saatu luotua.'}), 500

    return jsonify({'success': True, 'questions': cleaned, 'model': GEMINI_MODEL})


@app.route('/api/upload_image', methods=['POST'])
@login_required
def upload_image():
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403

    if 'image' not in request.files:
        return jsonify({'success': False, 'error': 'Tiedostoa ei valittu'}), 400

    file = request.files['image']
    if not file or not file.filename:
        return jsonify({'success': False, 'error': 'Tyhjä tiedostonimi'}), 400

    if not allowed_file(file.filename):
        return jsonify({'success': False, 'error': 'Sallitut muodot: png, jpg, jpeg, gif, webp'}), 400

    ext = file.filename.rsplit('.', 1)[1].lower()
    unique_name = f"{uuid.uuid4().hex}.{ext}"
    safe_name = secure_filename(unique_name)
    save_path = os.path.join(UPLOAD_FOLDER, safe_name)
    file.save(save_path)

    image_url = url_for('static', filename=f'uploads/{safe_name}')
    return jsonify({'success': True, 'image_url': image_url})


@app.route('/api/add_section', methods=['POST'])
@login_required
def add_section():
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    title = (request.json or {}).get('title', '').strip()
    if not title:
        return jsonify({'success': False, 'error': 'Otsikko puuttuu'}), 400
    db = get_db()
    db.execute('INSERT INTO sections (title) VALUES (?)', (title,))
    db.commit()
    return jsonify({'success': True})


@app.route('/api/update_section/<int:section_id>', methods=['PUT', 'POST'])
@login_required
def update_section(section_id):
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    title = ((request.json or {}).get('title') or '').strip()
    if not title:
        return jsonify({'success': False, 'error': 'Otsikko puuttuu'}), 400
    db = get_db()
    cur = db.execute('UPDATE sections SET title = ? WHERE id = ?', (title, section_id))
    db.commit()
    if cur.rowcount == 0:
        return jsonify({'success': False, 'error': 'Jaksoa ei löytynyt'}), 404
    return jsonify({'success': True})


@app.route('/api/delete_section/<int:section_id>', methods=['DELETE'])
@login_required
def delete_section(section_id):
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    db = get_db()
    cur = db.execute('DELETE FROM sections WHERE id = ?', (section_id,))
    db.commit()
    if cur.rowcount == 0:
        return jsonify({'success': False, 'error': 'Jaksoa ei löytynyt'}), 404
    return jsonify({'success': True})


@app.route('/api/add_unit', methods=['POST'])
@login_required
def add_unit():
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    data = request.json or {}
    section_id = data.get('section_id')
    title = (data.get('title') or '').strip()
    desc = (data.get('description') or '').strip()
    if not section_id or not title:
        return jsonify({'success': False, 'error': 'Pakollisia kenttiä puuttuu'}), 400
    db = get_db()
    db.execute(
        'INSERT INTO units (section_id, title, description) VALUES (?, ?, ?)',
        (section_id, title, desc)
    )
    db.commit()
    return jsonify({'success': True})


@app.route('/api/update_unit/<int:unit_id>', methods=['PUT', 'POST'])
@login_required
def update_unit(unit_id):
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    data = request.json or {}
    section_id = data.get('section_id')
    title = (data.get('title') or '').strip()
    desc = (data.get('description') or '').strip()
    if not title:
        return jsonify({'success': False, 'error': 'Osan nimi puuttuu'}), 400
    db = get_db()
    if section_id:
        cur = db.execute(
            'UPDATE units SET section_id = ?, title = ?, description = ? WHERE id = ?',
            (section_id, title, desc, unit_id)
        )
    else:
        cur = db.execute(
            'UPDATE units SET title = ?, description = ? WHERE id = ?',
            (title, desc, unit_id)
        )
    db.commit()
    if cur.rowcount == 0:
        return jsonify({'success': False, 'error': 'Osaa ei löytynyt'}), 404
    return jsonify({'success': True})


@app.route('/api/delete_unit/<int:unit_id>', methods=['DELETE'])
@login_required
def delete_unit(unit_id):
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    db = get_db()
    cur = db.execute('DELETE FROM units WHERE id = ?', (unit_id,))
    db.commit()
    if cur.rowcount == 0:
        return jsonify({'success': False, 'error': 'Osaa ei löytynyt'}), 404
    return jsonify({'success': True})


@app.route('/api/add_lesson', methods=['POST'])
@login_required
def add_lesson():
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    data = request.json or {}
    unit_id = data.get('unit_id')
    title = (data.get('title') or '').strip()
    if not unit_id or not title:
        return jsonify({'success': False, 'error': 'Pakollisia kenttiä puuttuu'}), 400
    db = get_db()
    db.execute('INSERT INTO lessons (unit_id, title) VALUES (?, ?)', (unit_id, title))
    db.commit()
    return jsonify({'success': True})


@app.route('/api/add_question', methods=['POST'])
@login_required
def add_question():
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    data = request.json or {}
    lesson_id = data.get('lesson_id')
    q_type = (data.get('type') or 'choice').strip()
    prompt = (data.get('prompt') or '').strip()
    answer = (data.get('answer') or '').strip()
    choices = (data.get('choices') or '').strip()
    image_url = (data.get('image_url') or '').strip()

    if not lesson_id or not prompt or not answer:
        return jsonify({'success': False, 'error': 'Täytä kysymys ja vastaus'}), 400

    db = get_db()
    ensure_schema_updates(db)
    db.execute('''
        INSERT INTO questions (lesson_id, type, prompt, answer, choices, image_url)
        VALUES (?, ?, ?, ?, ?, ?)
    ''', (lesson_id, q_type, prompt, answer, choices, image_url))
    db.commit()
    return jsonify({'success': True})


@app.route('/api/update_question/<int:question_id>', methods=['PUT', 'POST'])
@login_required
def update_question(question_id):
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    data = request.json or {}
    lesson_id = data.get('lesson_id')
    q_type = (data.get('type') or 'choice').strip()
    prompt = (data.get('prompt') or '').strip()
    answer = (data.get('answer') or '').strip()
    choices = (data.get('choices') or '').strip()
    image_url = (data.get('image_url') or '').strip()

    if not lesson_id or not prompt or not answer:
        return jsonify({'success': False, 'error': 'Täytä kysymys ja vastaus'}), 400

    db = get_db()
    ensure_schema_updates(db)
    cur = db.execute('''
        UPDATE questions
        SET lesson_id = ?, type = ?, prompt = ?, answer = ?, choices = ?, image_url = ?
        WHERE id = ?
    ''', (lesson_id, q_type, prompt, answer, choices, image_url, question_id))
    db.commit()

    if cur.rowcount == 0:
        return jsonify({'success': False, 'error': 'Tehtävää ei löytynyt'}), 404

    return jsonify({'success': True})


@app.route('/api/delete_question/<int:question_id>', methods=['DELETE'])
@login_required
def delete_question(question_id):
    if not session.get('is_admin'):
        return jsonify({'success': False, 'error': 'Ei admin-oikeuksia'}), 403
    db = get_db()
    db.execute('DELETE FROM questions WHERE id = ?', (question_id,))
    db.commit()
    return jsonify({'success': True})


@app.route('/api/get_lesson_questions/<int:lesson_id>')
@login_required
def get_lesson_questions(lesson_id):
    db = get_db()
    ensure_schema_updates(db)
    questions = db.execute('SELECT * FROM questions WHERE lesson_id = ?', (lesson_id,)).fetchall()
    q_list = [dict(q) for q in questions]
    random.shuffle(q_list)
    return jsonify(q_list)


@app.route('/api/get_random_questions')
@login_required
def get_random_questions():
    db = get_db()
    ensure_schema_updates(db)
    questions = db.execute('SELECT * FROM questions ORDER BY RANDOM() LIMIT 10').fetchall()
    return jsonify([dict(q) for q in questions])


@app.route('/api/ai_hint', methods=['POST'])
@login_required
def ai_hint():
    data = request.json or {}
    prompt_text = (data.get('prompt') or '').strip()
    q_type = (data.get('type') or '').strip()
    answer_hint = (data.get('answer') or '').strip()

    llm = get_local_llm()
    if llm is not None:
        first_char = answer_hint[:1].upper() if answer_hint else ''
        sys_msg = (
            "Olet ystävällinen anatomian opintojen paikallinen avustaja. "
            "Anna lyhyt (1-2 lausetta) muistisääntö tai vinkki suomeksi PALJASTAMATTA suoraan koko vastausta."
        )
        user_msg = (
            f"Tehtävätyyppi: {q_type}\n"
            f"Kysymys: {prompt_text}\n"
            f"Alkava kirjain tai rakenneviite: {first_char}"
        )
        try:
            out = llm.create_chat_completion(
                messages=[
                    {"role": "system", "content": sys_msg},
                    {"role": "user", "content": user_msg},
                ],
                max_tokens=90,
                temperature=0.4,
            )
            text = out["choices"][0]["message"]["content"].strip()
            if text:
                return jsonify({"success": True, "hint": text, "engine": "local-llm"})
        except Exception:
            pass

    first_letter = answer_hint[:1].upper() if answer_hint else "?"
    fallback = (
        f"Muistivinkki: pohdi rakenteen sijaintia kehossa ja sen päätehtävää. "
        f"Vastaus alkaa kirjaimella '{first_letter}' (pituus {len(answer_hint)} merkkiä)."
    )
    return jsonify({"success": True, "hint": fallback, "engine": "local-rule"})


@app.route('/api/complete_lesson', methods=['POST'])
@login_required
def complete_lesson():
    xp_gained = int((request.json or {}).get('xp', 10))
    db = get_db()
    user_id = session['user_id']

    db.execute(
        'UPDATE users SET xp = xp + ?, gems = gems + 5 WHERE id = ?',
        (xp_gained, user_id)
    )

    user = db.execute('SELECT history_data FROM users WHERE id = ?', (user_id,)).fetchone()
    if user and user['history_data']:
        parts = [int(x) for x in user['history_data'].split(',')]
    else:
        parts = [10, 20, 15, 30, 25, 50, 20]

    parts[-1] += xp_gained
    new_history = ','.join(map(str, parts))
    db.execute('UPDATE users SET history_data = ? WHERE id = ?', (new_history, user_id))

    db.commit()
    return jsonify({'success': True})


@app.route('/api/follow/<int:target_id>', methods=['POST'])
@login_required
def follow(target_id):
    if target_id == session['user_id']:
        return jsonify({'success': False}), 400
    db = get_db()
    try:
        db.execute(
            'INSERT INTO follows (follower_id, followed_id) VALUES (?, ?)',
            (session['user_id'], target_id)
        )
        db.commit()
    except sqlite3.IntegrityError:
        pass
    return jsonify({'success': True})


if __name__ == '__main__':
    if not os.path.exists(DATABASE):
        init_db()
    else:
        with app.app_context():
            db = get_db()
            table_check = db.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='users';"
            ).fetchone()
            if not table_check:
                init_db()
            else:
                ensure_schema_updates(db)

    app.run(debug=True, port=5000)