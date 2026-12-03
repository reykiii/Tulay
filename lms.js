
/* =====================================
   TULAY LEARNING MANAGEMENT SYSTEM
   ===================================== */

const LMS_BUCKET = 'classroom-materials';

const lmsOriginalRoom = showRoom;
const lmsOriginalTeacher = teacher;

// Determine classroom ownership
function lmsCanManage(rid) {
    return role === 'teacher' &&
        db.rooms[rid]?.owner === me;
}

// Display errors
async function lmsRun(action) {
    try {
        await action();
    } catch (error) {
        fail(error);
    }
}

// Teacher dashboard integration
teacher = function() {
    lmsOriginalTeacher();

    if (!client) return;

    const panel = document.createElement('div');
    panel.className = 'panel';

    panel.innerHTML = `
        <h2>Learning Management System</h2>
        <p>Manage classroom modules, PDFs,
        quizzes and student grades.</p>

        ${Object.values(db.rooms)
            .filter(r =>
                r.owner === me &&
                r.type === 'class')
            .map(r => `
                <p>
                    <button class="alt"
                        onclick="lmsClassroom('${r.id}')">
                        ${esc(r.name)}
                    </button>
                </p>
            `).join('')}

        <button onclick="createRoom('class')">
            + Create classroom
        </button>
    `;

    app.prepend(panel);
};

// Add classroom content button
showRoom = async function(id) {
    await lmsOriginalRoom(id);

    if (!client ||
        screen !== 'room' ||
        room !== id ||
        db.rooms[id]?.type !== 'class') return;

    const panel = document.createElement('div');
    panel.className = 'panel';

    panel.innerHTML = `
        <h2>Classroom content</h2>
        <p>Access modules, learning materials
        and assessments.</p>

        <button onclick="lmsClassroom('${id}')">
            Open classroom
        </button>
    `;

    app.prepend(panel);
};

// Classroom dashboard
async function lmsClassroom(rid) {
    await lmsRun(async () => {
        clearInterval(timer);

        const classroom = db.rooms[rid];
        if (!classroom) return;

        const modules = await checked(
            client.from('modules')
                .select('*')
                .eq('room', rid)
                .order('created_at')
        );

        const manage = lmsCanManage(rid);

        screen = 'lms';

        app.innerHTML = `
            <div class="panel">
                <button class="alt"
                    onclick="showRoom('${rid}')">
                    ← Back to classroom
                </button>

                <h1>${esc(classroom.name)}</h1>
                <p>Learning materials and assessments</p>

                <div class="row">
                    ${manage ? `
                        <button onclick="lmsCreateModule('${rid}')">
                            + Create module
                        </button>

                        <button class="alt"
                            onclick="lmsGradebook('${rid}')">
                            Gradebook
                        </button>
                    ` : ''}
                </div>
            </div>

            ${modules.map(m => `
                <div class="panel">
                    <span class="tag">
                        ${m.published
                            ? 'Published'
                            : 'Draft'}
                    </span>

                    <h2>${esc(m.title)}</h2>

                    <p>${esc(m.description)}</p>

                    <button onclick="lmsModule('${m.id}')">
                        Open module
                    </button>
                </div>
            `).join('') ||
                '<div class="panel">No modules yet.</div>'}
        `;
    });
}

// Create a module
async function lmsCreateModule(rid) {
    if (!lmsCanManage(rid)) return;

    app.innerHTML = `
        <div class="panel">
            <button class="alt"
                onclick="lmsClassroom('${rid}')">
                ← Back
            </button>

            <h2>Create learning module</h2>

            <form id="moduleForm">
                <label>Module title</label>
                <input id="moduleTitle"
                    required maxlength="150"
                    placeholder="Module 1: The Solar System">

                <label>Description</label>
                <textarea id="moduleDescription"
                    rows="5"></textarea>

                <p></p>
                <button>Create draft module</button>
            </form>
        </div>
    `;

    $('moduleForm').onsubmit = async e => {
        e.preventDefault();

        await lmsRun(async () => {
            const m = await checked(
                client.from('modules')
                    .insert({
                        room: rid,
                        owner: me,
                        title: $('moduleTitle').value.trim(),
                        description:
                            $('moduleDescription').value,
                        published: false
                    })
                    .select()
                    .single()
            );

            await lmsModule(m.id);
        });
    };
}

// Display module contents
async function lmsModule(mid) {
    await lmsRun(async () => {
        screen = 'lms';

        const m = await checked(
            client.from('modules')
                .select('*')
                .eq('id', mid)
                .single()
        );

        const materials = await checked(
            client.from('materials')
                .select('*')
                .eq('module_id', mid)
                .order('created_at')
        );

        const quizzes = await checked(
            client.from('quizzes')
                .select('*')
                .eq('module_id', mid)
                .order('created_at')
        );

        const manage = lmsCanManage(m.room);

        app.innerHTML = `
            <div class="panel">
                <button class="alt"
                    onclick="lmsClassroom('${m.room}')">
                    ← All modules
                </button>

                <h1>${esc(m.title)}</h1>
                <p>${esc(m.description)}</p>

                <span class="tag">
                    ${m.published ? 'Published' : 'Draft'}
                </span>

                ${manage ? `
                    <p></p>
                    <button onclick="lmsPublish(
                        '${mid}', ${!m.published})">
                        ${m.published
                            ? 'Unpublish'
                            : 'Publish module'}
                    </button>
                ` : ''}
            </div>

            <div class="panel">
                <h2>Learning materials</h2>

                ${materials.map(f => `
                    <p>
                        📄 ${esc(f.title)}

                        <button class="alt"
                            onclick="lmsReadPDF('${f.id}')">
                            Read PDF
                        </button>
                    </p>
                `).join('') || '<p>No PDFs yet.</p>'}

                ${manage && !m.published ? `
                    <hr>
                    <form id="pdfForm">
                        <label>Document title</label>
                        <input id="pdfTitle" required>

                        <label>Upload PDF (maximum 20 MB)</label>
                        <input type="file" id="pdfFile"
                            accept=".pdf,application/pdf"
                            required>

                        <p></p>
                        <button>Upload learning material</button>
                    </form>
                ` : ''}
            </div>

            <div class="panel">
                <h2>Assessments</h2>

                ${quizzes.map(q => `
                    <h3>${esc(q.title)}</h3>
                    <p>Passing score: ${q.passing_score}%</p>
                    <p>Reward: ${q.xp_reward} XP</p>

                    ${!manage ? `
                        <button onclick="lmsTakeQuiz('${q.id}')">
                            Open quiz
                        </button>
                    ` : ''}
                `).join('') || '<p>No quizzes yet.</p>'}

                ${manage && !m.published ? `
                    <button onclick="lmsQuizBuilder('${mid}')">
                        + Create quiz
                    </button>
                ` : ''}
            </div>
        `;

        if ($('pdfForm')) {
            $('pdfForm').onsubmit = async e => {
                e.preventDefault();

                await lmsUploadPDF(
                    m.room,
                    mid,
                    $('pdfTitle').value,
                    $('pdfFile').files[0]
                );
            };
        }
    });
}

// Publish or unpublish module
async function lmsPublish(mid, published) {
    await lmsRun(async () => {
        await checked(
            client.from('modules')
                .update({ published })
                .eq('id', mid)
        );

        await lmsModule(mid);
    });
}

// Upload a PDF to private storage
async function lmsUploadPDF(rid, mid, title, file) {
    await lmsRun(async () => {
        if (!lmsCanManage(rid)) return;

        if (!file ||
            file.type !== 'application/pdf') {
            throw new Error('Please select a PDF file.');
        }

        if (file.size > 20 * 1024 * 1024) {
            throw new Error('PDF exceeds the 20 MB limit.');
        }

        const path =
            `${rid}/${mid}/${crypto.randomUUID()}.pdf`;

        const button =
            $('pdfForm').querySelector('button');

        button.disabled = true;
        button.textContent = 'Uploading...';

        try {
            await checked(
                client.storage
                    .from(LMS_BUCKET)
                    .upload(path, file, {
                        contentType: 'application/pdf',
                        upsert: false
                    })
            );

            try {
                await checked(
                    client.from('materials').insert({
                        module_id: mid,
                        title: title.trim(),
                        file_path: path
                    })
                );
            } catch (error) {
                await client.storage
                    .from(LMS_BUCKET)
                    .remove([path]);

                throw error;
            }

            await lmsModule(mid);
        } finally {
            button.disabled = false;
            button.textContent = 'Upload learning material';
        }
    });
}

// Read private PDF using a temporary URL
async function lmsReadPDF(fid) {
    await lmsRun(async () => {
        const f = await checked(
            client.from('materials')
                .select('*')
                .eq('id', fid)
                .single()
        );

        const data = await checked(
            client.storage
                .from(LMS_BUCKET)
                .createSignedUrl(f.file_path, 3600)
        );

        app.innerHTML = `
            <div class="panel">
                <button class="alt"
                    onclick="lmsModule('${f.module_id}')">
                    ← Return to module
                </button>

                <h2>${esc(f.title)}</h2>

                <p>
                    <a href="${esc(data.signedUrl)}"
                        target="_blank"
                        rel="noopener noreferrer">
                        Open PDF in another tab
                    </a>
                </p>

                <iframe
                    title="${esc(f.title)}"
                    src="${esc(data.signedUrl)}"
                    style="width:100%;height:75vh;
                    border:1px solid #a4b69a;
                    border-radius:10px">
                </iframe>

                <p class="muted">
                    If the PDF does not display,
                    use the link above.
                </p>
            </div>
        `;
    });
}

// Quiz builder
function lmsQuizBuilder(mid) {
    app.innerHTML = `
        <div class="panel">
            <button class="alt"
                onclick="lmsModule('${mid}')">
                ← Return to module
            </button>

            <h2>Create assessment</h2>

            <form id="quizForm">
                <label>Quiz title</label>
                <input id="quizTitle" required>

                <label>Instructions</label>
                <textarea id="quizInstructions"
                    rows="3"></textarea>

                <label>Passing score (%)</label>
                <input id="passingScore" type="number"
                    min="0" max="100" value="75" required>

                <label>XP reward</label>
                <input id="quizXP" type="number"
                    min="0" max="200" value="100" required>

                <div id="questionList"></div>

                <p></p>

                <button type="button" class="alt"
                    onclick="lmsAddQuestion()">
                    + Add question
                </button>

                <button>Save quiz</button>
            </form>
        </div>
    `;

    lmsAddQuestion();

    $('quizForm').onsubmit = async e => {
        e.preventDefault();

        await lmsSaveQuiz(mid);
    };
}

// Add multiple-choice question
function lmsAddQuestion() {
    const container = $('questionList');

    const block = document.createElement('div');
    block.className = 'panel lms-question';

    block.innerHTML = `
        <h3>Question</h3>

        <label>Question text</label>
        <textarea class="question-text"
            rows="2" required></textarea>

        ${[1, 2, 3, 4].map(n => `
            <label>Option ${n}</label>
            <input class="question-option" required>
        `).join('')}

        <label>Correct answer</label>

        <select class="question-correct">
            ${[0, 1, 2, 3].map(n => `
                <option value="${n}">
                    Option ${n + 1}
                </option>
            `).join('')}
        </select>

        <label>Points</label>
        <input class="question-points"
            type="number" min="1" max="100"
            value="1" required>

        <p></p>

        <button type="button" class="alt"
            onclick="this.closest('.lms-question').remove()">
            Remove question
        </button>
    `;

    container.appendChild(block);
}

// Save quiz and protected answer keys
async function lmsSaveQuiz(mid) {
    await lmsRun(async () => {
        const blocks = [
            ...document.querySelectorAll('.lms-question')
        ];

        if (!blocks.length) {
            throw new Error('Add at least one question.');
        }

        const button = $('quizForm')
            .querySelector('button:not([type])');

        button.disabled = true;

        let q = null;

        try {
            q = await checked(
                client.from('quizzes')
                    .insert({
                        module_id: mid,
                        title: $('quizTitle').value.trim(),
                        instructions:
                            $('quizInstructions').value,
                        passing_score:
                            Number($('passingScore').value),
                        xp_reward:
                            Number($('quizXP').value)
                    })
                    .select()
                    .single()
            );

            for (let i = 0; i < blocks.length; i++) {
                const b = blocks[i];

                const question = await checked(
                    client.from('quiz_questions')
                        .insert({
                            quiz_id: q.id,
                            question: b.querySelector(
                                '.question-text').value,
                            options: [
                                ...b.querySelectorAll(
                                    '.question-option')
                            ].map(x => x.value),
                            points: Number(
                                b.querySelector(
                                    '.question-points').value),
                            position: i
                        })
                        .select()
                        .single()
                );

                await checked(
                    client.from('quiz_answer_keys')
                        .insert({
                            question_id: question.id,
                            correct_answer: Number(
                                b.querySelector(
                                    '.question-correct').value)
                        })
                );
            }

            await lmsModule(mid);
        } catch (error) {
            if (q) {
                await client.from('quizzes')
                    .delete()
                    .eq('id', q.id);
            }

            throw error;
        } finally {
            button.disabled = false;
        }
    });
}

// Student quiz interface
async function lmsTakeQuiz(qid) {
    await lmsRun(async () => {
        const q = await checked(
            client.from('quizzes')
                .select('*')
                .eq('id', qid)
                .single()
        );

        const previous = await checked(
            client.from('quiz_submissions')
                .select('*')
                .eq('quiz_id', qid)
                .eq('student_id', me)
                .maybeSingle()
        );

        if (previous) {
            lmsQuizResult(q.module_id, {
                score: previous.score,
                passed: previous.passed,
                xp: previous.xp_earned
            });

            return;
        }

        const questions = await checked(
            client.from('quiz_questions')
                .select('*')
                .eq('quiz_id', qid)
                .order('position')
        );

        app.innerHTML = `
            <div class="panel">
                <button class="alt"
                    onclick="lmsModule('${q.module_id}')">
                    ← Return to module
                </button>

                <h1>${esc(q.title)}</h1>
                <p>${esc(q.instructions)}</p>
                <p class="muted">
                    No time limit. Work at your own pace.
                </p>

                <form id="takeQuizForm">
                    ${questions.map((item, i) => `
                        <fieldset class="panel">
                            <legend>Question ${i + 1}</legend>

                            <h3>${esc(item.question)}</h3>

                            ${item.options.map((opt, n) => `
                                <label>
                                    <input type="radio"
                                        style="width:auto"
                                        name="${item.id}"
                                        value="${n}"
                                        required>

                                    ${esc(opt)}
                                </label>
                            `).join('')}
                        </fieldset>
                    `).join('')}

                    <button>Submit assessment</button>
                </form>
            </div>
        `;

        $('takeQuizForm').onsubmit = async e => {
            e.preventDefault();

            if (!confirm(
                'Submit your answers? This quiz allows one graded attempt.'
            )) return;

            const answers = Object.fromEntries(
                new FormData($('takeQuizForm'))
            );

            const button = $('takeQuizForm')
                .querySelector('button');

            button.disabled = true;

            await lmsRun(async () => {
                try {
                    const result = await checked(
                        client.rpc('submit_quiz', {
                            q_id: qid,
                            student_answers: answers
                        })
                    );

                    await refresh();

                    lmsQuizResult(q.module_id, result);
                } finally {
                    button.disabled = false;
                }
            });
        };
    });
}

// Student results
function lmsQuizResult(mid, result) {
    app.innerHTML = `
        <div class="panel center">
            <h1>Assessment completed</h1>

            <h1>${Number(result.score)}%</h1>

            <p>${result.passed
                ? 'You passed the assessment!'
                : 'You completed the assessment. Keep learning at your own pace.'}
            </p>

            <span class="tag">
                ${Number(result.xp)} XP earned
            </span>

            <p></p>

            <button onclick="lmsModule('${mid}')">
                Return to module
            </button>

            <button class="alt" onclick="home()">
                Return home
            </button>
        </div>
    `;
}

// Teacher gradebook
async function lmsGradebook(rid) {
    await lmsRun(async () => {
        if (!lmsCanManage(rid)) return;

        await refresh();

        const modules = await checked(
            client.from('modules')
                .select('*')
                .eq('room', rid)
        );

        const moduleIds = modules.map(m => m.id);

        const quizzes = moduleIds.length
            ? await checked(
                client.from('quizzes')
                    .select('*')
                    .in('module_id', moduleIds)
            )
            : [];

        const quizIds = quizzes.map(q => q.id);

        const results = quizIds.length
            ? await checked(
                client.from('quiz_submissions')
                    .select('*')
                    .in('quiz_id', quizIds)
            )
            : [];

        const students = Object.values(db.users)
            .filter(u =>
                u.role === 'student' &&
                u.rooms.includes(rid));

        app.innerHTML = `
            <div class="panel">
                <button class="alt"
                    onclick="lmsClassroom('${rid}')">
                    ← Classroom
                </button>

                <h1>Classroom gradebook</h1>

                <p>${students.length} enrolled students</p>

                <div style="overflow-x:auto">
                    <table>
                        <thead>
                            <tr>
                                <th>Student</th>
                                <th>Assessment</th>
                                <th>Score</th>
                                <th>Status</th>
                                <th>XP</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${students.map(s =>
                                quizzes.map(q => {
                                    const r = results.find(x =>
                                        x.student_id === s.id &&
                                        x.quiz_id === q.id
                                    );

                                    return `
                                        <tr>
                                            <td>${esc(s.name)}</td>
                                            <td>${esc(q.title)}</td>
                                            <td>${r
                                                ? r.score + '%'
                                                : '—'}</td>
                                            <td>${r
                                                ? r.passed
                                                    ? 'Passed'
                                                    : 'Completed'
                                                : 'Not submitted'}</td>
                                            <td>${r
                                                ? r.xp_earned
                                                : '—'}</td>
                                        </tr>
                                    `;
                                }).join('')
                            ).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    });
}
