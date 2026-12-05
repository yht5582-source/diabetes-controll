CREATE TABLE team_trial_member (
 id text PRIMARY KEY, label text NOT NULL,
 role text NOT NULL CHECK (role IN ('doctor','dietitian','educator')),
 active boolean NOT NULL DEFAULT true
);
CREATE TABLE team_trial_case (code text PRIMARY KEY CHECK (code ~ '^TEST[0-9]{2}$'));
INSERT INTO team_trial_case (code) VALUES ('TEST01'), ('TEST02');
CREATE TABLE team_trial_note (
 code text NOT NULL REFERENCES team_trial_case(code), author text NOT NULL REFERENCES team_trial_member(id),
 version integer NOT NULL CHECK(version>0), author_label text NOT NULL, role text NOT NULL,
 assessment text NOT NULL CHECK(length(assessment)<=2000), comment text NOT NULL CHECK(length(comment)<=2000),
 plan text NOT NULL CHECK(length(plan)<=2000), saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(code,author,version)
);
