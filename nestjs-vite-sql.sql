--
-- PostgreSQL database dump
--

\restrict NfgpjEDQ9IEoPFJ9Y7o8QWnQz3wOBcYUAqyDiStxfCH0PmCS6Td5mJZbnbHbZmL

-- Dumped from database version 19.0 (Debian 19.0-2.pgdg13+1)
-- Dumped by pg_dump version 19.0 (Debian 19.0-2.pgdg13+1)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

DROP INDEX IF EXISTS public.upload_file_md5_idx;
DROP INDEX IF EXISTS public.post_code_key;
DROP INDEX IF EXISTS public."dict_type_dictType_key";
DROP INDEX IF EXISTS public.department_code_key;
DROP INDEX IF EXISTS public."cron_task_taskKey_key";
DROP INDEX IF EXISTS public."cron_log_taskKey_create_time_idx";
DROP INDEX IF EXISTS public."config_configKey_key";
ALTER TABLE IF EXISTS ONLY public."user" DROP CONSTRAINT IF EXISTS user_pkey;
ALTER TABLE IF EXISTS ONLY public.upload_file DROP CONSTRAINT IF EXISTS upload_file_pkey;
ALTER TABLE IF EXISTS ONLY public.role DROP CONSTRAINT IF EXISTS role_pkey;
ALTER TABLE IF EXISTS ONLY public.post DROP CONSTRAINT IF EXISTS post_pkey;
ALTER TABLE IF EXISTS ONLY public.personnel DROP CONSTRAINT IF EXISTS personnel_pkey;
ALTER TABLE IF EXISTS ONLY public.operation_log DROP CONSTRAINT IF EXISTS operation_log_pkey;
ALTER TABLE IF EXISTS ONLY public.notice DROP CONSTRAINT IF EXISTS notice_pkey;
ALTER TABLE IF EXISTS ONLY public.menu DROP CONSTRAINT IF EXISTS menu_pkey;
ALTER TABLE IF EXISTS ONLY public.login_log DROP CONSTRAINT IF EXISTS login_log_pkey;
ALTER TABLE IF EXISTS ONLY public.dict_type DROP CONSTRAINT IF EXISTS dict_type_pkey;
ALTER TABLE IF EXISTS ONLY public.dict_data DROP CONSTRAINT IF EXISTS dict_data_pkey;
ALTER TABLE IF EXISTS ONLY public.department DROP CONSTRAINT IF EXISTS department_pkey;
ALTER TABLE IF EXISTS ONLY public.cron_task DROP CONSTRAINT IF EXISTS cron_task_pkey;
ALTER TABLE IF EXISTS ONLY public.cron_log DROP CONSTRAINT IF EXISTS cron_log_pkey;
ALTER TABLE IF EXISTS ONLY public.config DROP CONSTRAINT IF EXISTS config_pkey;
ALTER TABLE IF EXISTS ONLY public.auth DROP CONSTRAINT IF EXISTS auth_pkey;
ALTER TABLE IF EXISTS public."user" ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.upload_file ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.role ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.post ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.personnel ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.operation_log ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.notice ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.menu ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.login_log ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.dict_type ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.dict_data ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.department ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.cron_task ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.cron_log ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.config ALTER COLUMN id DROP DEFAULT;
ALTER TABLE IF EXISTS public.auth ALTER COLUMN id DROP DEFAULT;
DROP SEQUENCE IF EXISTS public.user_id_seq;
DROP TABLE IF EXISTS public."user";
DROP SEQUENCE IF EXISTS public.upload_file_id_seq;
DROP TABLE IF EXISTS public.upload_file;
DROP SEQUENCE IF EXISTS public.role_id_seq;
DROP TABLE IF EXISTS public.role;
DROP SEQUENCE IF EXISTS public.post_id_seq;
DROP TABLE IF EXISTS public.post;
DROP SEQUENCE IF EXISTS public.personnel_id_seq;
DROP TABLE IF EXISTS public.personnel;
DROP SEQUENCE IF EXISTS public.operation_log_id_seq;
DROP TABLE IF EXISTS public.operation_log;
DROP SEQUENCE IF EXISTS public.notice_id_seq;
DROP TABLE IF EXISTS public.notice;
DROP SEQUENCE IF EXISTS public.menu_id_seq;
DROP TABLE IF EXISTS public.menu;
DROP SEQUENCE IF EXISTS public.login_log_id_seq;
DROP TABLE IF EXISTS public.login_log;
DROP SEQUENCE IF EXISTS public.dict_type_id_seq;
DROP TABLE IF EXISTS public.dict_type;
DROP SEQUENCE IF EXISTS public.dict_data_id_seq;
DROP TABLE IF EXISTS public.dict_data;
DROP SEQUENCE IF EXISTS public.department_id_seq;
DROP TABLE IF EXISTS public.department;
DROP SEQUENCE IF EXISTS public.cron_task_id_seq;
DROP TABLE IF EXISTS public.cron_task;
DROP SEQUENCE IF EXISTS public.cron_log_id_seq;
DROP TABLE IF EXISTS public.cron_log;
DROP SEQUENCE IF EXISTS public.config_id_seq;
DROP TABLE IF EXISTS public.config;
DROP SEQUENCE IF EXISTS public.auth_id_seq;
DROP TABLE IF EXISTS public.auth;
SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: auth; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auth (
    id integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    name character varying(255) NOT NULL,
    permission character varying(255) NOT NULL,
    type character varying(255) NOT NULL,
    description character varying(255) NOT NULL,
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone,
    menu_id integer
);


--
-- Name: auth_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.auth_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: auth_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.auth_id_seq OWNED BY public.auth.id;


--
-- Name: config; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.config (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    "configKey" character varying(100) NOT NULL,
    "configValue" text NOT NULL,
    "configType" character varying(20) DEFAULT 'string'::character varying NOT NULL,
    "isBuiltin" boolean DEFAULT false NOT NULL,
    status integer DEFAULT 1 NOT NULL,
    remark character varying(500),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: config_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.config_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: config_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.config_id_seq OWNED BY public.config.id;


--
-- Name: cron_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cron_log (
    id integer NOT NULL,
    "taskKey" character varying(100) NOT NULL,
    "taskName" character varying(100) NOT NULL,
    "startTime" timestamp(6) without time zone NOT NULL,
    "endTime" timestamp(6) without time zone NOT NULL,
    duration integer NOT NULL,
    status integer DEFAULT 1 NOT NULL,
    message character varying(500),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: cron_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.cron_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: cron_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.cron_log_id_seq OWNED BY public.cron_log.id;


--
-- Name: cron_task; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cron_task (
    id integer NOT NULL,
    "taskKey" character varying(100) NOT NULL,
    "taskName" character varying(100) NOT NULL,
    cron character varying(100) NOT NULL,
    status integer DEFAULT 1 NOT NULL,
    description character varying(500),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: cron_task_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.cron_task_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: cron_task_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.cron_task_id_seq OWNED BY public.cron_task.id;


--
-- Name: department; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.department (
    id integer NOT NULL,
    parent_id integer DEFAULT 0 NOT NULL,
    name character varying(100) NOT NULL,
    code character varying(100) NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    leader character varying(100),
    phone character varying(30),
    email character varying(100),
    status boolean DEFAULT true NOT NULL,
    remark character varying(500),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: department_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.department_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: department_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.department_id_seq OWNED BY public.department.id;


--
-- Name: dict_data; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dict_data (
    id integer NOT NULL,
    "dictType" character varying(100) NOT NULL,
    label character varying(100) NOT NULL,
    value character varying(100) NOT NULL,
    tag character varying(20) DEFAULT 'info'::character varying NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    status integer DEFAULT 1 NOT NULL,
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: dict_data_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.dict_data_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: dict_data_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.dict_data_id_seq OWNED BY public.dict_data.id;


--
-- Name: dict_type; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.dict_type (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    "dictType" character varying(100) NOT NULL,
    status integer DEFAULT 1 NOT NULL,
    remark character varying(500),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: dict_type_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.dict_type_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: dict_type_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.dict_type_id_seq OWNED BY public.dict_type.id;


--
-- Name: login_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.login_log (
    id integer NOT NULL,
    username character varying(64) NOT NULL,
    ip character varying(64) NOT NULL,
    location character varying(128),
    browser character varying(128),
    os character varying(128),
    status boolean DEFAULT true NOT NULL,
    message character varying(255),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: login_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.login_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: login_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.login_log_id_seq OWNED BY public.login_log.id;


--
-- Name: menu; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.menu (
    id integer NOT NULL,
    index integer DEFAULT 0 NOT NULL,
    type integer NOT NULL,
    "parentId" integer NOT NULL,
    path character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    "nameZH" character varying(255) NOT NULL,
    component character varying(255) NOT NULL,
    redirect character varying(255),
    status boolean DEFAULT true NOT NULL,
    meta jsonb,
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: menu_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.menu_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: menu_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.menu_id_seq OWNED BY public.menu.id;


--
-- Name: notice; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.notice (
    id integer NOT NULL,
    title character varying(200) NOT NULL,
    content text NOT NULL,
    type character varying(20) DEFAULT 'notice'::character varying NOT NULL,
    "isTop" boolean DEFAULT false NOT NULL,
    status integer DEFAULT 0 NOT NULL,
    "publisherName" character varying(100) NOT NULL,
    "publisherId" integer,
    "publishTime" timestamp(6) without time zone,
    "viewCount" integer DEFAULT 0 NOT NULL,
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: notice_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.notice_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: notice_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.notice_id_seq OWNED BY public.notice.id;


--
-- Name: operation_log; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.operation_log (
    id integer NOT NULL,
    "userId" integer,
    username character varying(64),
    module character varying(64) NOT NULL,
    method character varying(16) NOT NULL,
    url character varying(255) NOT NULL,
    params jsonb,
    status boolean DEFAULT true NOT NULL,
    message character varying(255),
    duration integer,
    ip character varying(64),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: operation_log_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.operation_log_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: operation_log_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.operation_log_id_seq OWNED BY public.operation_log.id;


--
-- Name: personnel; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.personnel (
    id integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    username character varying(255) NOT NULL,
    gender integer NOT NULL,
    "idCard" character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    address character varying(255) NOT NULL,
    status integer NOT NULL,
    avatar character varying(255) NOT NULL,
    detail jsonb,
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: personnel_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.personnel_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: personnel_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.personnel_id_seq OWNED BY public.personnel.id;


--
-- Name: post; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.post (
    id integer NOT NULL,
    name character varying(100) NOT NULL,
    code character varying(100) NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    status boolean DEFAULT true NOT NULL,
    remark character varying(500),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: post_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.post_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: post_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.post_id_seq OWNED BY public.post.id;


--
-- Name: role; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.role (
    id integer NOT NULL,
    sort integer DEFAULT 0 NOT NULL,
    role character varying(255) NOT NULL,
    name character varying(255) NOT NULL,
    description character varying(255) NOT NULL,
    status boolean DEFAULT true NOT NULL,
    "useMenus" text NOT NULL,
    "useProTable" text NOT NULL,
    "authButton" text NOT NULL,
    data_scope integer DEFAULT 1 NOT NULL,
    custom_dept text DEFAULT ''::text NOT NULL,
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.role_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.role_id_seq OWNED BY public.role.id;


--
-- Name: upload_file; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.upload_file (
    id integer NOT NULL,
    md5 character varying(64) NOT NULL,
    "originalName" character varying(255) NOT NULL,
    filename character varying(512) NOT NULL,
    path character varying(1024) NOT NULL,
    "mimeType" character varying(100),
    size integer NOT NULL,
    category character varying(20) DEFAULT 'other'::character varying NOT NULL,
    "uploaderId" integer,
    "uploaderName" character varying(100),
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: upload_file_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.upload_file_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: upload_file_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.upload_file_id_seq OWNED BY public.upload_file.id;


--
-- Name: user; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public."user" (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    username character varying(255) NOT NULL,
    password character varying(255) NOT NULL,
    roles text,
    phone character varying(255),
    email character varying(255),
    avatar character varying(255),
    status boolean DEFAULT true NOT NULL,
    department_id integer,
    post_id integer,
    create_time timestamp(6) without time zone DEFAULT CURRENT_TIMESTAMP,
    update_time timestamp(6) without time zone,
    delete_time timestamp(6) without time zone
);


--
-- Name: user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.user_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.user_id_seq OWNED BY public."user".id;


--
-- Name: auth id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth ALTER COLUMN id SET DEFAULT nextval('public.auth_id_seq'::regclass);


--
-- Name: config id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.config ALTER COLUMN id SET DEFAULT nextval('public.config_id_seq'::regclass);


--
-- Name: cron_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cron_log ALTER COLUMN id SET DEFAULT nextval('public.cron_log_id_seq'::regclass);


--
-- Name: cron_task id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cron_task ALTER COLUMN id SET DEFAULT nextval('public.cron_task_id_seq'::regclass);


--
-- Name: department id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.department ALTER COLUMN id SET DEFAULT nextval('public.department_id_seq'::regclass);


--
-- Name: dict_data id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dict_data ALTER COLUMN id SET DEFAULT nextval('public.dict_data_id_seq'::regclass);


--
-- Name: dict_type id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dict_type ALTER COLUMN id SET DEFAULT nextval('public.dict_type_id_seq'::regclass);


--
-- Name: login_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.login_log ALTER COLUMN id SET DEFAULT nextval('public.login_log_id_seq'::regclass);


--
-- Name: menu id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu ALTER COLUMN id SET DEFAULT nextval('public.menu_id_seq'::regclass);


--
-- Name: notice id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice ALTER COLUMN id SET DEFAULT nextval('public.notice_id_seq'::regclass);


--
-- Name: operation_log id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operation_log ALTER COLUMN id SET DEFAULT nextval('public.operation_log_id_seq'::regclass);


--
-- Name: personnel id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel ALTER COLUMN id SET DEFAULT nextval('public.personnel_id_seq'::regclass);


--
-- Name: post id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.post ALTER COLUMN id SET DEFAULT nextval('public.post_id_seq'::regclass);


--
-- Name: role id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role ALTER COLUMN id SET DEFAULT nextval('public.role_id_seq'::regclass);


--
-- Name: upload_file id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.upload_file ALTER COLUMN id SET DEFAULT nextval('public.upload_file_id_seq'::regclass);


--
-- Name: user id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."user" ALTER COLUMN id SET DEFAULT nextval('public.user_id_seq'::regclass);


--
-- Data for Name: auth; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.auth (id, sort, name, permission, type, description, create_time, update_time, delete_time, menu_id) FROM stdin;
1	1	用户新增	system:user:add	button	用户新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	4
2	2	用户编辑	system:user:edit	button	用户编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	4
3	3	用户删除	system:user:delete	button	用户删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	4
4	4	用户导入	system:user:import	button	用户导入	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	4
5	5	用户导出	system:user:export	button	用户导出	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	4
6	6	重置密码	system:user:resetPwd	button	重置密码	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	4
7	7	角色新增	system:role:add	button	角色新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	5
8	8	角色编辑	system:role:edit	button	角色编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	5
9	9	角色删除	system:role:delete	button	角色删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	5
10	10	角色授权	system:role:auth	button	角色授权	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	5
11	11	菜单新增	system:menu:add	button	菜单新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	6
12	12	菜单编辑	system:menu:edit	button	菜单编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	6
13	13	菜单删除	system:menu:delete	button	菜单删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	6
14	14	部门新增	system:dept:add	button	部门新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	7
15	15	部门编辑	system:dept:edit	button	部门编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	7
16	16	部门删除	system:dept:delete	button	部门删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	7
17	17	岗位新增	system:post:add	button	岗位新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	8
18	18	岗位编辑	system:post:edit	button	岗位编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	8
19	19	岗位删除	system:post:delete	button	岗位删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	8
20	20	字典新增	system:dict:add	button	字典新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	9
21	21	字典编辑	system:dict:edit	button	字典编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	9
22	22	字典删除	system:dict:delete	button	字典删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	9
23	23	参数新增	system:config:add	button	参数新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	10
24	24	参数编辑	system:config:edit	button	参数编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	10
25	25	参数删除	system:config:delete	button	参数删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	10
26	26	公告新增	system:notice:add	button	公告新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	11
27	27	公告编辑	system:notice:edit	button	公告编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	11
28	28	公告删除	system:notice:delete	button	公告删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	11
29	29	文件删除	system:file:delete	button	文件删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	12
30	30	文件导出	system:file:export	button	文件导出	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	12
31	31	任务新增	system:task:add	button	任务新增	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	13
32	32	任务编辑	system:task:edit	button	任务编辑	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	13
33	33	任务删除	system:task:delete	button	任务删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	13
34	34	操作日志清空	system:operlog:clear	button	操作日志清空	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	15
35	35	操作日志导出	system:operlog:export	button	操作日志导出	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	15
36	36	登录日志清空	system:loginlog:clear	button	登录日志清空	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	16
37	37	登录日志导出	system:loginlog:export	button	登录日志导出	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	16
38	38	系统日志清空	system:syslog:clear	button	系统日志清空	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	17
39	39	强制下线	system:online:forceLogout	button	强制下线	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	20
40	40	缓存删除	system:cache:delete	button	缓存删除	2026-12-05 13:37:00.390784	2026-12-05 13:37:00.390784	\N	21
41	99	角色导出	system:role:export	button	角色导出	2026-12-05 13:54:01.692905	2026-12-05 13:54:01.692905	\N	5
42	99	公告导出	system:notice:export	button	公告导出	2026-12-05 13:54:01.694411	2026-12-05 13:54:01.694411	\N	11
\.


--
-- Data for Name: config; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.config (id, name, "configKey", "configValue", "configType", "isBuiltin", status, remark, create_time, update_time, delete_time) FROM stdin;
\.


--
-- Data for Name: cron_log; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.cron_log (id, "taskKey", "taskName", "startTime", "endTime", duration, status, message, create_time) FROM stdin;
\.


--
-- Data for Name: cron_task; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.cron_task (id, "taskKey", "taskName", cron, status, description, create_time, update_time, delete_time) FROM stdin;
1	clean_operation_log	清理过期操作日志	0 02 * * *	1	每天 2 点清理 30 天前的操作日志	2026-12-05 12:22:56.669	2026-12-05 12:22:56.669	\N
3	clean_login_log	清理过期登录日志	0 03 * * *	1	每天 3 点清理 30 天前的登录日志	2026-12-05 12:22:56.677	2026-12-05 12:22:56.677	\N
4	clean_temp_file	清理过期临时文件	0 04 * * *	1	每天 4 点扫描 7 天前的上传临时文件	2026-12-05 12:22:56.681	2026-12-05 12:22:56.681	\N
5	clean_task_log	清理任务执行日志	0 05 * * *	1	每天 5 点清理执行日志，仅保留最近 1000 条	2026-12-05 12:22:56.687	2026-12-05 12:22:56.687	\N
\.


--
-- Data for Name: department; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.department (id, parent_id, name, code, sort, leader, phone, email, status, remark, create_time, update_time, delete_time) FROM stdin;
1	0	总部	HQ	0	\N	\N	\N	t	\N	2026-12-05 12:18:02.838631	2026-12-05 12:18:02.838631	\N
\.


--
-- Data for Name: dict_data; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dict_data (id, "dictType", label, value, tag, sort, status, create_time, update_time, delete_time) FROM stdin;
\.


--
-- Data for Name: dict_type; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.dict_type (id, name, "dictType", status, remark, create_time, update_time, delete_time) FROM stdin;
\.


--
-- Data for Name: login_log; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.login_log (id, username, ip, location, browser, os, status, message, create_time) FROM stdin;
1	admin	127.0.0.1	\N	Chrome	Linux	f	密码错误	2026-12-05 12:23:16.764
2	admin	127.0.0.1	\N	Chrome	Linux	f	密码错误	2026-12-05 12:23:22.949
3	admin	127.0.0.1	\N	Chrome	Linux	f	密码错误	2026-12-05 12:23:29.595
4	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:23:35.409
5	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:26:23.235
6	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:26:36.259
7	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:26:45.647
8	admin	:	\N	未知	未知	f	密码错误	2026-12-05 12:26:45.923
9	admin	:	\N	未知	未知	f	密码错误	2026-12-05 12:26:46.034
10	admin	:	\N	未知	未知	f	密码错误	2026-12-05 12:26:46.146
11	admin	:	\N	未知	未知	f	密码错误	2026-12-05 12:26:46.257
12	admin	:	\N	未知	未知	f	密码错误次数达上限,账号已锁定	2026-12-05 12:26:46.37
13	admin	:	\N	未知	未知	f	账号已锁定	2026-12-05 12:26:46.427
14	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:27:22.989
15	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:27:23.326
16	admin	127.0.0.1	\N	Chrome	Linux	f	密码错误	2026-12-05 12:27:45.674
17	admin	127.0.0.1	\N	Chrome	Linux	f	密码错误	2026-12-05 12:28:18.57
18	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 12:31:56.655
19	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 12:32:09.595
20	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 12:33:33.332
21	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:36:47.76
22	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 12:40:03.407
23	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:48:20.976
24	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 12:52:13.213
25	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 12:53:30.29
26	admin	:	\N	未知	未知	t	登录成功	2026-12-05 12:58:33.429
27	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 12:59:09.097
28	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:20:56.317
29	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:21:01.392
30	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:21:10.118
31	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:21:15.91
32	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:21:22.511
33	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:21:41.231
34	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:22:15.321
35	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 13:24:32.19
36	limited	:	\N	未知	未知	f	用户不存在	2026-12-05 13:55:33.175
37	limited	:	\N	未知	未知	f	用户不存在	2026-12-05 13:55:40.124
38	limited	:	\N	未知	未知	t	登录成功	2026-12-05 13:56:45.931
39	admin	:	\N	未知	未知	t	登录成功	2026-12-05 13:56:46.146
40	admin	:	\N	未知	未知	t	登录成功	2026-12-05 14:05:30.239
41	admin	:	\N	未知	未知	t	登录成功	2026-12-05 14:06:39.012
42	admin	127.0.0.1	\N	Chrome	Linux	t	登录成功	2026-12-05 14:07:45.4
\.


--
-- Data for Name: menu; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.menu (id, index, type, "parentId", path, name, "nameZH", component, redirect, status, meta, create_time, update_time, delete_time) FROM stdin;
1	0	1	0	/home/index	home	首页	/home/index	\N	t	{"icon": "HomeFilled", "title": "首页", "isFull": false, "isHide": false, "isLink": "", "isAffix": true, "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 12:36:42.245394	\N
2	1	1	0	/dataScreen/index	dataScreen	数据大屏	/dataScreen/index	\N	t	{"icon": "Histogram", "title": "数据大屏", "isFull": true, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}	2026-12-05 12:36:42.245394	2026-12-05 12:36:42.245394	\N
3	2	0	0	/system	system	系统管理		/system/userManage	t	{"icon": "Setting", "title": "系统管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 12:36:42.245394	\N
14	3	0	0	/logs	logs	日志管理		/logs/operLog	t	{"icon": "Document", "title": "日志管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 12:36:42.245394	\N
18	4	0	0	/monitor	monitor	系统监控		/monitor/server	t	{"icon": "Odometer", "title": "系统监控", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 12:36:42.245394	\N
6	2	1	3	/system/menuManage	menuManage	菜单管理	/system/menuManage/index	\N	t	{"icon": "", "title": "菜单管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:24:53.213	\N
7	3	1	3	/system/departmentManage	departmentManage	部门管理	/system/departmentManage/index	\N	t	{"icon": "", "title": "部门管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:24:57.927	\N
9	5	1	3	/system/dictManage	dictManage	字典管理	/system/dictManage/index	\N	t	{"icon": "", "title": "字典管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:03.04	\N
5	1	1	3	/system/roleManage	roleManage	角色管理	/system/roleManage/index	\N	t	{"icon": "", "title": "角色管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:24:48.451	\N
10	6	1	3	/system/configManage	configManage	系统参数	/system/configManage/index	\N	t	{"icon": "", "title": "系统参数", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:08.619	\N
11	7	1	3	/system/noticeManage	noticeManage	通知公告	/system/noticeManage/index	\N	t	{"icon": "", "title": "通知公告", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:13.746	\N
12	8	1	3	/system/fileManage	fileManage	文件管理	/system/fileManage/index	\N	t	{"icon": "", "title": "文件管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:17.915	\N
13	9	1	3	/system/timingTask	timingTask	定时任务	/system/timingTask/index	\N	t	{"icon": "", "title": "定时任务", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:22.084	\N
16	1	1	14	/logs/loginLog	loginLog	登录日志	/system/loginLog/index	\N	t	{"icon": "", "title": "登录日志", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:33.289	\N
17	2	1	14	/logs/systemLog	systemLog	系统日志	/system/systemLog/index	\N	t	{"icon": "", "title": "系统日志", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:37.374	\N
19	0	1	18	/monitor/server	serverMonitor	服务监控	/system/monitor/index	\N	t	{"icon": "", "title": "服务监控", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:46.307	\N
20	1	1	18	/monitor/online	onlineUser	在线用户	/system/onlineUser/index	\N	t	{"icon": "", "title": "在线用户", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:50.593	\N
21	2	1	18	/monitor/cache	cacheMonitor	缓存监控	/system/cacheMonitor/index	\N	t	{"icon": "", "title": "缓存监控", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:54.591	\N
23	0	1	22	/proTable/useProTable	useProTable	使用 ProTable	/proTable/useProTable/index	\N	t	{"icon": "", "title": "使用 ProTable", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:01.789	\N
25	1	1	22	/proTable/useTreeFilter	useTreeFilter	使用 TreeFilter	/proTable/useTreeFilter/index	\N	t	{"icon": "", "title": "使用 TreeFilter", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:05.188	\N
27	2	1	22	/proTable/useSelectFilter	useSelectFilter	使用 SelectFilter	/proTable/useSelectFilter/index	\N	t	{"icon": "", "title": "使用 SelectFilter", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:08.707	\N
28	3	1	22	/proTable/treeProTable	treeProTable	树形 ProTable	/proTable/treeProTable/index	\N	t	{"icon": "", "title": "树形 ProTable", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:12.189	\N
29	4	1	22	/proTable/complexProTable	complexProTable	复杂 ProTable	/proTable/complexProTable/index	\N	t	{"icon": "", "title": "复杂 ProTable", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:16.027	\N
32	0	1	31	/assembly/guide	guide	引导页	/assembly/guide/index	\N	t	{"icon": "", "title": "引导页", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}	2026-12-05 12:44:00.84052	2026-12-05 13:26:28.208	\N
8	4	1	3	/system/postManage	postManage	岗位管理	/system/postManage/index	\N	t	{"icon": "", "title": "岗位管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:29:04.149	\N
24	0	1	23	/proTable/useProTable/detail	useProTableDetail	ProTable 详情	/proTable/useProTable/detail	\N	t	{"icon": "", "title": "ProTable 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}	2026-12-05 12:44:00.84052	2026-12-05 13:29:35.835	\N
26	0	1	25	/proTable/useTreeFilter/detail	useTreeFilterDetail	TreeFilter 详情	/proTable/useTreeFilter/detail	\N	t	{"icon": "", "title": "TreeFilter 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}	2026-12-05 12:44:00.84052	2026-12-05 13:29:44.117	\N
58	10	1	0	/webGL/index	webGL	webGL	/webGL/index	\N	t	{"icon": "DataLine", "title": "webGL", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}	2026-12-05 12:44:00.84052	2026-12-05 12:44:00.84052	\N
22	5	0	0	/proTable	proTable	超级表格		/proTable/useProTable	t	{"icon": "MessageBox", "title": "超级表格", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}	2026-12-05 12:48:15.897798	2026-12-05 12:48:15.897798	\N
43	7	0	0	/authManage	authManage	权限管理		/authManage/menu	t	{"icon": "Lock", "title": "权限管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}	2026-12-05 12:48:15.897798	2026-12-05 12:48:15.897798	\N
46	8	0	0	/formDemo	formDemo	表单 Form		/formDemo/proForm	t	{"icon": "Edit", "title": "表单 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}	2026-12-05 12:48:15.897798	2026-12-05 12:48:15.897798	\N
51	9	0	0	/directives	directives	自定义指令		/directives/copyDirect	t	{"icon": "Flag", "title": "自定义指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}	2026-12-05 12:48:15.897798	2026-12-05 12:48:15.897798	\N
59	99	0	0	/testDir	testDirMenu			\N	t	\N	2026-12-05 12:58:33.445	2026-12-05 12:58:33.558	2026-12-05 12:58:33.555
31	6	0	0	/assembly	assembly	常用组件		/assembly/guide	t	{"icon": "Aim", "title": "常用组件", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}	2026-12-05 12:48:15.897798	2026-12-05 12:59:25.483	\N
4	0	1	3	/system/userManage	userManage	用户管理	/system/userManage/index	\N	t	{"icon": "", "title": "用户管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:24:44.138	\N
15	0	1	14	/logs/operLog	operLog	操作日志	/system/operLog/index	\N	t	{"icon": "", "title": "操作日志", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:36:42.245394	2026-12-05 13:25:29.231	\N
37	4	1	31	/assembly/treeFilter	treeFilter	树形筛选器	/assembly/treeFilter/index	\N	t	{"icon": "", "title": "树形筛选器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:45.823	\N
38	5	1	31	/assembly/svgIcon	svgIcon	SVG 图标	/assembly/svgIcon/index	\N	t	{"icon": "", "title": "SVG 图标", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:49.707	\N
39	6	1	31	/assembly/uploadFile	uploadFile	文件上传	/assembly/uploadFile/index	\N	t	{"icon": "", "title": "文件上传", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:54.101	\N
40	7	1	31	/assembly/batchImport	batchImport	批量添加数据	/assembly/batchImport/index	\N	t	{"icon": "", "title": "批量添加数据", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:57.76	\N
41	8	1	31	/assembly/wangEditor	wangEditor	富文本编辑器	/assembly/wangEditor/index	\N	t	{"icon": "", "title": "富文本编辑器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:01.424	\N
42	9	1	31	/assembly/draggable	draggable	拖拽组件	/assembly/draggable/index	\N	t	{"icon": "", "title": "拖拽组件", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:06.682	\N
44	0	1	43	/authManage/menu	authMenu	菜单权限	/auth/menu/index	\N	t	{"icon": "", "title": "菜单权限", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:13.371	\N
45	1	1	43	/authManage/button	authButton	按钮权限	/auth/button/index	\N	t	{"icon": "", "title": "按钮权限", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:17.168	\N
47	0	1	46	/formDemo/proForm	proForm	超级 Form	/form/proForm/index	\N	t	{"icon": "", "title": "超级 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:23.596	\N
48	1	1	46	/formDemo/basicForm	basicForm	基础 Form	/form/basicForm/index	\N	t	{"icon": "", "title": "基础 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:27.712	\N
49	2	1	46	/formDemo/validateForm	validateForm	校验 Form	/form/validateForm/index	\N	t	{"icon": "", "title": "校验 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:31.738	\N
50	3	1	46	/formDemo/dynamicForm	dynamicForm	动态 Form	/form/dynamicForm/index	\N	t	{"icon": "", "title": "动态 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:35.474	\N
52	0	1	51	/directives/copyDirect	copyDirect	复制指令	/directives/copyDirect/index	\N	t	{"icon": "", "title": "复制指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:45.468	\N
53	1	1	51	/directives/watermarkDirect	watermarkDirect	水印指令	/directives/watermarkDirect/index	\N	t	{"icon": "", "title": "水印指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:49.208	\N
54	2	1	51	/directives/dragDirect	dragDirect	拖拽指令	/directives/dragDirect/index	\N	t	{"icon": "", "title": "拖拽指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:55.623	\N
56	4	1	51	/directives/throttleDirect	throttleDirect	节流指令	/directives/throttleDirect/index	\N	t	{"icon": "", "title": "节流指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:28:05.133	\N
57	5	1	51	/directives/longpressDirect	longpressDirect	长按指令	/directives/longpressDirect/index	\N	t	{"icon": "", "title": "长按指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:28:08.69	\N
34	0	1	33	/assembly/tabs/detail	tabsDetail	Tab 详情	/assembly/tabs/detail	\N	t	{"icon": "", "title": "Tab 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}	2026-12-05 12:44:00.84052	2026-12-05 13:30:03.335	\N
35	2	1	31	/assembly/selectIcon	selectIcon	图标选择器	/assembly/selectIcon/index	\N	t	{"icon": "", "title": "图标选择器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:30:08.761	\N
30	5	1	22	/proTable/document	proTableDocument	ProTable 文档	/proTable/document/index	\N	t	{"icon": "", "title": "ProTable 文档", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}	2026-12-05 12:44:00.84052	2026-12-05 13:26:20.677	\N
33	1	1	31	/assembly/tabs	tabs	标签页操作	/assembly/tabs/index	\N	t	{"icon": "", "title": "标签页操作", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:36.235	\N
36	3	1	31	/assembly/selectFilter	selectFilter	分类筛选器	/assembly/selectFilter/index	\N	t	{"icon": "", "title": "分类筛选器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:26:39.918	\N
55	3	1	51	/directives/debounceDirect	debounceDirect	防抖指令	/directives/debounceDirect/index	\N	t	{"icon": "", "title": "防抖指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}	2026-12-05 12:44:00.84052	2026-12-05 13:27:59.56	\N
\.


--
-- Data for Name: notice; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.notice (id, title, content, type, "isTop", status, "publisherName", "publisherId", "publishTime", "viewCount", create_time, update_time, delete_time) FROM stdin;
\.


--
-- Data for Name: operation_log; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.operation_log (id, "userId", username, module, method, url, params, status, message, duration, ip, create_time) FROM stdin;
1	1	admin	用户管理	POST	/api/system/users/export	\N	t	操作成功	35	:	2026-12-05 12:26:23.301
2	1	admin	在线用户	DELETE	/api/system/monitor/online/1	\N	t	操作成功	0	:	2026-12-05 12:26:24.655
3	1	admin	用户管理	POST	/api/system/users/import	\N	f	导入失败,共 1 处错误:\n第4行:用户名 zhangsan 在表内重复	21	:	2026-12-05 12:26:36.312
4	1	admin	用户管理	POST	/api/system/users/import	\N	t	操作成功	123	:	2026-12-05 12:26:45.799
5	1	admin	菜单管理	POST	/api/system/menus	{"meta": {"icon": "Menu", "title": "测试分组"}, "name": "testDirMenu", "path": "/testDir", "type": 0, "index": 99, "status": true, "parentId": 0}	t	操作成功	4	:	2026-12-05 12:58:33.448
6	1	admin	菜单管理	POST	/api/system/menus	{"meta": {"icon": "Menu", "title": "测试页面"}, "name": "testPageMenu", "path": "/testPage", "type": 1, "index": 99, "status": true, "parentId": 0}	f	页面类型必须填写组件地址	0	:	2026-12-05 12:58:33.533
7	1	admin	菜单管理	PUT	/api/system/menus/59	{"type": 1}	f	页面类型必须填写组件地址	2	:	2026-12-05 12:58:33.546
8	1	admin	菜单管理	DELETE	/api/system/menus/59	\N	t	操作成功	5	:	2026-12-05 12:58:33.56
9	1	admin	菜单管理	PUT	/api/system/menus/31	{"id": 31, "meta": {"icon": "Aim", "title": "常用组件", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}, "name": "assembly", "path": "/assembly", "type": 0, "index": 6, "nameZH": "常用组件", "status": true, "children": [{"id": 32, "meta": {"icon": "Guide", "title": "引导页", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}, "name": "guide", "path": "/assembly/guide", "type": 1, "index": 0, "nameZH": "引导页", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/guide/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 33, "meta": {"icon": "Tickets", "title": "标签页操作", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "tabs", "path": "/assembly/tabs", "type": 1, "index": 1, "nameZH": "标签页操作", "status": true, "children": [{"id": 34, "meta": {"icon": "Tickets", "title": "Tab 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}, "name": "tabsDetail", "path": "/assembly/tabs/detail", "type": 1, "index": 0, "nameZH": "Tab 详情", "status": true, "children": [], "parentId": 33, "redirect": null, "component": "/assembly/tabs/detail", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}], "parentId": 31, "redirect": null, "component": "/assembly/tabs/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 35, "meta": {"icon": "Bucket", "title": "图标选择器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "selectIcon", "path": "/assembly/selectIcon", "type": 1, "index": 2, "nameZH": "图标选择器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/selectIcon/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 36, "meta": {"icon": "Filter", "title": "分类筛选器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "selectFilter", "path": "/assembly/selectFilter", "type": 1, "index": 3, "nameZH": "分类筛选器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/selectFilter/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 37, "meta": {"icon": "Share", "title": "树形筛选器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "treeFilter", "path": "/assembly/treeFilter", "type": 1, "index": 4, "nameZH": "树形筛选器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/treeFilter/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 38, "meta": {"icon": "PictureFilled", "title": "SVG 图标", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "svgIcon", "path": "/assembly/svgIcon", "type": 1, "index": 5, "nameZH": "SVG 图标", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/svgIcon/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 39, "meta": {"icon": "UploadFilled", "title": "文件上传", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "uploadFile", "path": "/assembly/uploadFile", "type": 1, "index": 6, "nameZH": "文件上传", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/uploadFile/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 40, "meta": {"icon": "DocumentAdd", "title": "批量添加数据", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "batchImport", "path": "/assembly/batchImport", "type": 1, "index": 7, "nameZH": "批量添加数据", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/batchImport/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 41, "meta": {"icon": "EditPen", "title": "富文本编辑器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "wangEditor", "path": "/assembly/wangEditor", "type": 1, "index": 8, "nameZH": "富文本编辑器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/wangEditor/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}, {"id": 42, "meta": {"icon": "Rank", "title": "拖拽组件", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "draggable", "path": "/assembly/draggable", "type": 1, "index": 9, "nameZH": "拖拽组件", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/draggable/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}], "parentId": 0, "redirect": "/assembly/guide", "component": "", "createTime": "2026-12-05T12:48:15.897Z", "deleteTime": null, "updateTime": "2026-12-05T12:48:15.897Z"}	t	操作成功	3	127.0.0.1	2026-12-05 12:59:25.486
10	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"title": "用户管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "userManage", "path": "/system/userManage", "type": 1, "index": 0, "nameZH": "用户管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/userManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	10	127.0.0.1	2026-12-05 13:18:09.165
11	1	admin	菜单管理	PUT	/api/system/menus/5	{"id": 5, "meta": {"title": "角色管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "roleManage", "path": "/system/roleManage", "type": 1, "index": 1, "nameZH": "角色管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/roleManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:18:17.233
12	1	admin	菜单管理	PUT	/api/system/menus/6	{"id": 6, "meta": {"title": "菜单管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "menuManage", "path": "/system/menuManage", "type": 1, "index": 2, "nameZH": "菜单管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/menuManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:18:23.261
13	1	admin	菜单管理	PUT	/api/system/menus/7	{"id": 7, "meta": {"title": "部门管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "departmentManage", "path": "/system/departmentManage", "type": 1, "index": 3, "nameZH": "部门管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/departmentManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	2	127.0.0.1	2026-12-05 13:18:29.037
14	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"title": "用户管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": true}, "name": "userManage", "path": "/system/userManage", "type": 1, "index": 0, "nameZH": "用户管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/userManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T13:18:09.161Z"}	t	操作成功	9	127.0.0.1	2026-12-05 13:19:17.62
15	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"icon": "", "title": "用户管理"}}	t	操作成功	2	:	2026-12-05 13:21:10.134
16	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"icon": "", "title": "用户管理"}}	t	操作成功	3	:	2026-12-05 13:21:22.553
17	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"icon": "User", "title": "用户管理"}}	t	操作成功	3	:	2026-12-05 13:21:22.583
18	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"icon": "", "title": "用户管理"}}	t	操作成功	3	:	2026-12-05 13:22:15.452
19	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"icon": "User", "title": "用户管理"}}	t	操作成功	2	:	2026-12-05 13:22:15.536
20	1	admin	菜单管理	PUT	/api/system/menus/4	{"id": 4, "meta": {"icon": "", "title": "用户管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "userManage", "path": "/system/userManage", "type": 1, "index": 0, "nameZH": "用户管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/userManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T13:22:15.534Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:24:44.143
21	1	admin	菜单管理	PUT	/api/system/menus/5	{"id": 5, "meta": {"icon": "", "title": "角色管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "roleManage", "path": "/system/roleManage", "type": 1, "index": 1, "nameZH": "角色管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/roleManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T13:18:17.229Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:24:48.455
22	1	admin	菜单管理	PUT	/api/system/menus/6	{"id": 6, "meta": {"icon": "", "title": "菜单管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "menuManage", "path": "/system/menuManage", "type": 1, "index": 2, "nameZH": "菜单管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/menuManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T13:18:23.257Z"}	t	操作成功	3	127.0.0.1	2026-12-05 13:24:53.215
23	1	admin	菜单管理	PUT	/api/system/menus/7	{"id": 7, "meta": {"icon": "", "title": "部门管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "departmentManage", "path": "/system/departmentManage", "type": 1, "index": 3, "nameZH": "部门管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/departmentManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T13:18:29.036Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:24:57.931
24	1	admin	菜单管理	PUT	/api/system/menus/9	{"id": 9, "meta": {"icon": "", "title": "字典管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "dictManage", "path": "/system/dictManage", "type": 1, "index": 5, "nameZH": "字典管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/dictManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:25:03.044
25	1	admin	菜单管理	PUT	/api/system/menus/10	{"id": 10, "meta": {"icon": "", "title": "系统参数", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "configManage", "path": "/system/configManage", "type": 1, "index": 6, "nameZH": "系统参数", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/configManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:25:08.623
26	1	admin	菜单管理	PUT	/api/system/menus/11	{"id": 11, "meta": {"icon": "", "title": "通知公告", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "noticeManage", "path": "/system/noticeManage", "type": 1, "index": 7, "nameZH": "通知公告", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/noticeManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:25:13.751
27	1	admin	菜单管理	PUT	/api/system/menus/12	{"id": 12, "meta": {"icon": "", "title": "文件管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "fileManage", "path": "/system/fileManage", "type": 1, "index": 8, "nameZH": "文件管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/fileManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:25:17.92
28	1	admin	菜单管理	PUT	/api/system/menus/13	{"id": 13, "meta": {"icon": "", "title": "定时任务", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "timingTask", "path": "/system/timingTask", "type": 1, "index": 9, "nameZH": "定时任务", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/timingTask/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	3	127.0.0.1	2026-12-05 13:25:22.086
29	1	admin	菜单管理	PUT	/api/system/menus/15	{"id": 15, "meta": {"icon": "", "title": "操作日志", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "operLog", "path": "/logs/operLog", "type": 1, "index": 0, "nameZH": "操作日志", "status": true, "children": [], "parentId": 14, "redirect": null, "component": "/system/operLog/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	2	127.0.0.1	2026-12-05 13:25:29.233
30	1	admin	菜单管理	PUT	/api/system/menus/16	{"id": 16, "meta": {"icon": "", "title": "登录日志", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "loginLog", "path": "/logs/loginLog", "type": 1, "index": 1, "nameZH": "登录日志", "status": true, "children": [], "parentId": 14, "redirect": null, "component": "/system/loginLog/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	3	127.0.0.1	2026-12-05 13:25:33.291
31	1	admin	菜单管理	PUT	/api/system/menus/17	{"id": 17, "meta": {"icon": "", "title": "系统日志", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "systemLog", "path": "/logs/systemLog", "type": 1, "index": 2, "nameZH": "系统日志", "status": true, "children": [], "parentId": 14, "redirect": null, "component": "/system/systemLog/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:25:37.378
32	1	admin	菜单管理	PUT	/api/system/menus/19	{"id": 19, "meta": {"icon": "", "title": "服务监控", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "serverMonitor", "path": "/monitor/server", "type": 1, "index": 0, "nameZH": "服务监控", "status": true, "children": [], "parentId": 18, "redirect": null, "component": "/system/monitor/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:25:46.311
33	1	admin	菜单管理	PUT	/api/system/menus/20	{"id": 20, "meta": {"icon": "", "title": "在线用户", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "onlineUser", "path": "/monitor/online", "type": 1, "index": 1, "nameZH": "在线用户", "status": true, "children": [], "parentId": 18, "redirect": null, "component": "/system/onlineUser/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:25:50.597
34	1	admin	菜单管理	PUT	/api/system/menus/21	{"id": 21, "meta": {"icon": "", "title": "缓存监控", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "cacheMonitor", "path": "/monitor/cache", "type": 1, "index": 2, "nameZH": "缓存监控", "status": true, "children": [], "parentId": 18, "redirect": null, "component": "/system/cacheMonitor/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:25:54.595
35	1	admin	菜单管理	PUT	/api/system/menus/23	{"id": 23, "meta": {"icon": "", "title": "使用 ProTable", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "useProTable", "path": "/proTable/useProTable", "type": 1, "index": 0, "nameZH": "使用 ProTable", "status": true, "children": [{"id": 24, "meta": {"icon": "Document", "title": "ProTable 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}, "name": "useProTableDetail", "path": "/proTable/useProTable/detail", "type": 1, "index": 0, "nameZH": "ProTable 详情", "status": true, "children": [], "parentId": 23, "redirect": null, "component": "/proTable/useProTable/detail", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}], "parentId": 22, "redirect": null, "component": "/proTable/useProTable/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:26:01.793
36	1	admin	菜单管理	PUT	/api/system/menus/25	{"id": 25, "meta": {"icon": "", "title": "使用 TreeFilter", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "useTreeFilter", "path": "/proTable/useTreeFilter", "type": 1, "index": 1, "nameZH": "使用 TreeFilter", "status": true, "children": [{"id": 26, "meta": {"icon": "Document", "title": "TreeFilter 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}, "name": "useTreeFilterDetail", "path": "/proTable/useTreeFilter/detail", "type": 1, "index": 0, "nameZH": "TreeFilter 详情", "status": true, "children": [], "parentId": 25, "redirect": null, "component": "/proTable/useTreeFilter/detail", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}], "parentId": 22, "redirect": null, "component": "/proTable/useTreeFilter/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:05.192
37	1	admin	菜单管理	PUT	/api/system/menus/27	{"id": 27, "meta": {"icon": "", "title": "使用 SelectFilter", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "useSelectFilter", "path": "/proTable/useSelectFilter", "type": 1, "index": 2, "nameZH": "使用 SelectFilter", "status": true, "children": [], "parentId": 22, "redirect": null, "component": "/proTable/useSelectFilter/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:08.712
38	1	admin	菜单管理	PUT	/api/system/menus/28	{"id": 28, "meta": {"icon": "", "title": "树形 ProTable", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "treeProTable", "path": "/proTable/treeProTable", "type": 1, "index": 3, "nameZH": "树形 ProTable", "status": true, "children": [], "parentId": 22, "redirect": null, "component": "/proTable/treeProTable/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:12.193
39	1	admin	菜单管理	PUT	/api/system/menus/29	{"id": 29, "meta": {"icon": "", "title": "复杂 ProTable", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "complexProTable", "path": "/proTable/complexProTable", "type": 1, "index": 4, "nameZH": "复杂 ProTable", "status": true, "children": [], "parentId": 22, "redirect": null, "component": "/proTable/complexProTable/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:26:16.031
40	1	admin	菜单管理	PUT	/api/system/menus/30	{"id": 30, "meta": {"icon": "", "title": "ProTable 文档", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}, "name": "proTableDocument", "path": "/proTable/document", "type": 1, "index": 5, "nameZH": "ProTable 文档", "status": true, "children": [], "parentId": 22, "redirect": null, "component": "/proTable/document/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:26:20.681
41	1	admin	菜单管理	PUT	/api/system/menus/32	{"id": 32, "meta": {"icon": "", "title": "引导页", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}, "name": "guide", "path": "/assembly/guide", "type": 1, "index": 0, "nameZH": "引导页", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/guide/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:28.212
42	1	admin	菜单管理	PUT	/api/system/menus/33	{"id": 33, "meta": {"icon": "", "title": "标签页操作", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "tabs", "path": "/assembly/tabs", "type": 1, "index": 1, "nameZH": "标签页操作", "status": true, "children": [{"id": 34, "meta": {"icon": "Tickets", "title": "Tab 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "isKeepAlive": false}, "name": "tabsDetail", "path": "/assembly/tabs/detail", "type": 1, "index": 0, "nameZH": "Tab 详情", "status": true, "children": [], "parentId": 33, "redirect": null, "component": "/assembly/tabs/detail", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}], "parentId": 31, "redirect": null, "component": "/assembly/tabs/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	3	127.0.0.1	2026-12-05 13:26:36.238
43	1	admin	菜单管理	PUT	/api/system/menus/36	{"id": 36, "meta": {"icon": "", "title": "分类筛选器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "selectFilter", "path": "/assembly/selectFilter", "type": 1, "index": 3, "nameZH": "分类筛选器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/selectFilter/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:26:39.922
44	1	admin	菜单管理	PUT	/api/system/menus/37	{"id": 37, "meta": {"icon": "", "title": "树形筛选器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "treeFilter", "path": "/assembly/treeFilter", "type": 1, "index": 4, "nameZH": "树形筛选器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/treeFilter/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:45.827
45	1	admin	菜单管理	PUT	/api/system/menus/38	{"id": 38, "meta": {"icon": "", "title": "SVG 图标", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "svgIcon", "path": "/assembly/svgIcon", "type": 1, "index": 5, "nameZH": "SVG 图标", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/svgIcon/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:49.712
46	1	admin	菜单管理	PUT	/api/system/menus/39	{"id": 39, "meta": {"icon": "", "title": "文件上传", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "uploadFile", "path": "/assembly/uploadFile", "type": 1, "index": 6, "nameZH": "文件上传", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/uploadFile/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:54.106
47	1	admin	菜单管理	PUT	/api/system/menus/40	{"id": 40, "meta": {"icon": "", "title": "批量添加数据", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "batchImport", "path": "/assembly/batchImport", "type": 1, "index": 7, "nameZH": "批量添加数据", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/batchImport/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:26:57.764
48	1	admin	菜单管理	PUT	/api/system/menus/41	{"id": 41, "meta": {"icon": "", "title": "富文本编辑器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "wangEditor", "path": "/assembly/wangEditor", "type": 1, "index": 8, "nameZH": "富文本编辑器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/wangEditor/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	6	127.0.0.1	2026-12-05 13:27:01.428
49	1	admin	菜单管理	PUT	/api/system/menus/42	{"id": 42, "meta": {"icon": "", "title": "拖拽组件", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "draggable", "path": "/assembly/draggable", "type": 1, "index": 9, "nameZH": "拖拽组件", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/draggable/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:06.688
50	1	admin	菜单管理	PUT	/api/system/menus/44	{"id": 44, "meta": {"icon": "", "title": "菜单权限", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "authMenu", "path": "/authManage/menu", "type": 1, "index": 0, "nameZH": "菜单权限", "status": true, "children": [], "parentId": 43, "redirect": null, "component": "/auth/menu/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:13.375
51	1	admin	菜单管理	PUT	/api/system/menus/45	{"id": 45, "meta": {"icon": "", "title": "按钮权限", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "authButton", "path": "/authManage/button", "type": 1, "index": 1, "nameZH": "按钮权限", "status": true, "children": [], "parentId": 43, "redirect": null, "component": "/auth/button/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:17.172
52	1	admin	菜单管理	PUT	/api/system/menus/47	{"id": 47, "meta": {"icon": "", "title": "超级 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "proForm", "path": "/formDemo/proForm", "type": 1, "index": 0, "nameZH": "超级 Form", "status": true, "children": [], "parentId": 46, "redirect": null, "component": "/form/proForm/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:23.6
53	1	admin	菜单管理	PUT	/api/system/menus/48	{"id": 48, "meta": {"icon": "", "title": "基础 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "basicForm", "path": "/formDemo/basicForm", "type": 1, "index": 1, "nameZH": "基础 Form", "status": true, "children": [], "parentId": 46, "redirect": null, "component": "/form/basicForm/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:27.716
54	1	admin	菜单管理	PUT	/api/system/menus/49	{"id": 49, "meta": {"icon": "", "title": "校验 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "validateForm", "path": "/formDemo/validateForm", "type": 1, "index": 2, "nameZH": "校验 Form", "status": true, "children": [], "parentId": 46, "redirect": null, "component": "/form/validateForm/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:31.743
55	1	admin	菜单管理	PUT	/api/system/menus/50	{"id": 50, "meta": {"icon": "", "title": "动态 Form", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "dynamicForm", "path": "/formDemo/dynamicForm", "type": 1, "index": 3, "nameZH": "动态 Form", "status": true, "children": [], "parentId": 46, "redirect": null, "component": "/form/dynamicForm/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:35.478
56	1	admin	菜单管理	PUT	/api/system/menus/52	{"id": 52, "meta": {"icon": "", "title": "复制指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "copyDirect", "path": "/directives/copyDirect", "type": 1, "index": 0, "nameZH": "复制指令", "status": true, "children": [], "parentId": 51, "redirect": null, "component": "/directives/copyDirect/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:45.472
57	1	admin	菜单管理	PUT	/api/system/menus/53	{"id": 53, "meta": {"icon": "", "title": "水印指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "watermarkDirect", "path": "/directives/watermarkDirect", "type": 1, "index": 1, "nameZH": "水印指令", "status": true, "children": [], "parentId": 51, "redirect": null, "component": "/directives/watermarkDirect/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:49.212
58	1	admin	菜单管理	PUT	/api/system/menus/54	{"id": 54, "meta": {"icon": "", "title": "拖拽指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "dragDirect", "path": "/directives/dragDirect", "type": 1, "index": 2, "nameZH": "拖拽指令", "status": true, "children": [], "parentId": 51, "redirect": null, "component": "/directives/dragDirect/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:27:55.627
59	1	admin	菜单管理	PUT	/api/system/menus/55	{"id": 55, "meta": {"icon": "", "title": "防抖指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "debounceDirect", "path": "/directives/debounceDirect", "type": 1, "index": 3, "nameZH": "防抖指令", "status": true, "children": [], "parentId": 51, "redirect": null, "component": "/directives/debounceDirect/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:27:59.564
60	1	admin	菜单管理	PUT	/api/system/menus/56	{"id": 56, "meta": {"icon": "", "title": "节流指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "throttleDirect", "path": "/directives/throttleDirect", "type": 1, "index": 4, "nameZH": "节流指令", "status": true, "children": [], "parentId": 51, "redirect": null, "component": "/directives/throttleDirect/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	4	127.0.0.1	2026-12-05 13:28:05.137
61	1	admin	菜单管理	PUT	/api/system/menus/57	{"id": 57, "meta": {"icon": "", "title": "长按指令", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "longpressDirect", "path": "/directives/longpressDirect", "type": 1, "index": 5, "nameZH": "长按指令", "status": true, "children": [], "parentId": 51, "redirect": null, "component": "/directives/longpressDirect/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:28:08.694
62	1	admin	菜单管理	PUT	/api/system/menus/8	{"id": 8, "meta": {"icon": "", "title": "岗位管理", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "postManage", "path": "/system/postManage", "type": 1, "index": 4, "nameZH": "岗位管理", "status": true, "children": [], "parentId": 3, "redirect": null, "component": "/system/postManage/index", "createTime": "2026-12-05T12:36:42.245Z", "deleteTime": null, "updateTime": "2026-12-05T12:36:42.245Z"}	t	操作成功	11	127.0.0.1	2026-12-05 13:29:04.153
63	1	admin	菜单管理	PUT	/api/system/menus/24	{"id": 24, "meta": {"icon": "", "title": "ProTable 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}, "name": "useProTableDetail", "path": "/proTable/useProTable/detail", "type": 1, "index": 0, "nameZH": "ProTable 详情", "status": true, "children": [], "parentId": 23, "redirect": null, "component": "/proTable/useProTable/detail", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	12	127.0.0.1	2026-12-05 13:29:35.839
64	1	admin	菜单管理	PUT	/api/system/menus/26	{"id": 26, "meta": {"icon": "", "title": "TreeFilter 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}, "name": "useTreeFilterDetail", "path": "/proTable/useTreeFilter/detail", "type": 1, "index": 0, "nameZH": "TreeFilter 详情", "status": true, "children": [], "parentId": 25, "redirect": null, "component": "/proTable/useTreeFilter/detail", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:29:44.121
65	1	admin	菜单管理	PUT	/api/system/menus/34	{"id": 34, "meta": {"icon": "", "title": "Tab 详情", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": false}, "name": "tabsDetail", "path": "/assembly/tabs/detail", "type": 1, "index": 0, "nameZH": "Tab 详情", "status": true, "children": [], "parentId": 33, "redirect": null, "component": "/assembly/tabs/detail", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	10	127.0.0.1	2026-12-05 13:30:03.338
66	1	admin	菜单管理	PUT	/api/system/menus/35	{"id": 35, "meta": {"icon": "", "title": "图标选择器", "isFull": false, "isHide": false, "isLink": "", "isAffix": false, "activeMenu": "", "isKeepAlive": true}, "name": "selectIcon", "path": "/assembly/selectIcon", "type": 1, "index": 2, "nameZH": "图标选择器", "status": true, "children": [], "parentId": 31, "redirect": null, "component": "/assembly/selectIcon/index", "createTime": "2026-12-05T12:44:00.840Z", "deleteTime": null, "updateTime": "2026-12-05T12:44:00.840Z"}	t	操作成功	5	127.0.0.1	2026-12-05 13:30:08.765
67	4	limited	用户管理	PUT	/api/system/users/3	{"id": 3, "name": "李四-改"}	t	操作成功	5	:	2026-12-05 13:56:46.022
68	1	admin	用户管理	DELETE	/api/system/users/3	\N	t	操作成功	3	:	2026-12-05 13:56:46.165
\.


--
-- Data for Name: personnel; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.personnel (id, sort, username, gender, "idCard", email, address, status, avatar, detail, create_time, update_time, delete_time) FROM stdin;
\.


--
-- Data for Name: post; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.post (id, name, code, sort, status, remark, create_time, update_time, delete_time) FROM stdin;
\.


--
-- Data for Name: role; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.role (id, sort, role, name, description, status, "useMenus", "useProTable", "authButton", data_scope, custom_dept, create_time, update_time, delete_time) FROM stdin;
2	99	limited	受限编辑员	仅可编辑用户	t	4		2	1		2026-12-05 13:55:25.089152	2026-12-05 13:55:25.089152	\N
1	0	admin	管理员	系统管理员	t	1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58		1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42	1		2026-12-05 12:20:18.583536	2026-12-05 12:20:18.583536	\N
\.


--
-- Data for Name: upload_file; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.upload_file (id, md5, "originalName", filename, path, "mimeType", size, category, "uploaderId", "uploaderName", create_time, update_time, delete_time) FROM stdin;
\.


--
-- Data for Name: user; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public."user" (id, name, username, password, roles, phone, email, avatar, status, department_id, post_id, create_time, update_time, delete_time) FROM stdin;
1	管理员	admin	$2b$10$aCYM1JapoyBYPGT4SEK.0.FxaqUv/g9R5sxmXmq0PxjUiiYhQ0yAS	1	\N	\N	\N	t	1	\N	2026-12-05 12:18:02.840713	2026-12-05 12:18:02.840713	\N
2	张三	zhangsan	$2b$10$lY.L5o4I0e9Tq6.H2nFfbeqA5g373QhbYAweOCPufOt9Kn6ReUqeK		13800000000	zs@ex.com	\N	t	1	\N	2026-12-05 12:26:45.794	2026-12-05 12:26:45.794	\N
4	受限用户	limited	$2b$10$VHs0CbWUX70r54PJg.7yZOSwWvcmCYUaY0T2Vj.9oHSNatyF1Tdyi	2	\N	\N	\N	t	1	\N	2026-12-05 13:56:37.637206	2026-12-05 13:56:37.637206	\N
3	李四-改	lisi	$2b$10$88Pr2.FodfeGvvy4e2KYoOG1mFPTu3NDb1Rln13sFShuiE8j2UNxu		\N	\N	\N	t	1	\N	2026-12-05 12:26:45.795	2026-12-05 13:56:46.162	2026-12-05 13:56:46.162
\.


--
-- Name: auth_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.auth_id_seq', 42, true);


--
-- Name: config_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.config_id_seq', 1, false);


--
-- Name: cron_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.cron_log_id_seq', 1, false);


--
-- Name: cron_task_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.cron_task_id_seq', 5, true);


--
-- Name: department_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.department_id_seq', 1, true);


--
-- Name: dict_data_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dict_data_id_seq', 1, false);


--
-- Name: dict_type_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.dict_type_id_seq', 1, false);


--
-- Name: login_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.login_log_id_seq', 42, true);


--
-- Name: menu_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.menu_id_seq', 59, true);


--
-- Name: notice_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.notice_id_seq', 1, false);


--
-- Name: operation_log_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.operation_log_id_seq', 68, true);


--
-- Name: personnel_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.personnel_id_seq', 1, false);


--
-- Name: post_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.post_id_seq', 1, false);


--
-- Name: role_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.role_id_seq', 1, true);


--
-- Name: upload_file_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.upload_file_id_seq', 1, false);


--
-- Name: user_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.user_id_seq', 4, true);


--
-- Name: auth auth_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auth
    ADD CONSTRAINT auth_pkey PRIMARY KEY (id);


--
-- Name: config config_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.config
    ADD CONSTRAINT config_pkey PRIMARY KEY (id);


--
-- Name: cron_log cron_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cron_log
    ADD CONSTRAINT cron_log_pkey PRIMARY KEY (id);


--
-- Name: cron_task cron_task_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cron_task
    ADD CONSTRAINT cron_task_pkey PRIMARY KEY (id);


--
-- Name: department department_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.department
    ADD CONSTRAINT department_pkey PRIMARY KEY (id);


--
-- Name: dict_data dict_data_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dict_data
    ADD CONSTRAINT dict_data_pkey PRIMARY KEY (id);


--
-- Name: dict_type dict_type_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.dict_type
    ADD CONSTRAINT dict_type_pkey PRIMARY KEY (id);


--
-- Name: login_log login_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.login_log
    ADD CONSTRAINT login_log_pkey PRIMARY KEY (id);


--
-- Name: menu menu_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.menu
    ADD CONSTRAINT menu_pkey PRIMARY KEY (id);


--
-- Name: notice notice_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.notice
    ADD CONSTRAINT notice_pkey PRIMARY KEY (id);


--
-- Name: operation_log operation_log_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.operation_log
    ADD CONSTRAINT operation_log_pkey PRIMARY KEY (id);


--
-- Name: personnel personnel_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.personnel
    ADD CONSTRAINT personnel_pkey PRIMARY KEY (id);


--
-- Name: post post_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.post
    ADD CONSTRAINT post_pkey PRIMARY KEY (id);


--
-- Name: role role_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.role
    ADD CONSTRAINT role_pkey PRIMARY KEY (id);


--
-- Name: upload_file upload_file_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.upload_file
    ADD CONSTRAINT upload_file_pkey PRIMARY KEY (id);


--
-- Name: user user_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public."user"
    ADD CONSTRAINT user_pkey PRIMARY KEY (id);


--
-- Name: config_configKey_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "config_configKey_key" ON public.config USING btree ("configKey");


--
-- Name: cron_log_taskKey_create_time_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX "cron_log_taskKey_create_time_idx" ON public.cron_log USING btree ("taskKey", create_time);


--
-- Name: cron_task_taskKey_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "cron_task_taskKey_key" ON public.cron_task USING btree ("taskKey");


--
-- Name: department_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX department_code_key ON public.department USING btree (code);


--
-- Name: dict_type_dictType_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX "dict_type_dictType_key" ON public.dict_type USING btree ("dictType");


--
-- Name: post_code_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX post_code_key ON public.post USING btree (code);


--
-- Name: upload_file_md5_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX upload_file_md5_idx ON public.upload_file USING btree (md5);


--
-- PostgreSQL database dump complete
--

\unrestrict NfgpjEDQ9IEoPFJ9Y7o8QWnQz3wOBcYUAqyDiStxfCH0PmCS6Td5mJZbnbHbZmL

