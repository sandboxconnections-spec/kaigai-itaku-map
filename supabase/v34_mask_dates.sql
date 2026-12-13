-- v34：日付（2027-08-01・2027.8.1）を、電話番号と間違えて伏せない
-- 学生の記録・朝の報告・出張の申請・学習の提出で使う mask_contacts を1つ直すだけ。表・決まり（RLS）・今ある行は変えない。何度流しても同じ結果になる
-- v12 のあとなら、いつ流してもよい。画面（app/contacts.js）と同じ決まり。どちらを先に入れても動く（流すまでは、今までどおり伏せる）
-- やり方：日付の前後と区切りに chr(1) を挟む → 電話番号の並びとして続かなくなる → 伏せる → chr(1) を消す

create or replace function public.mask_contacts(t text) returns text
language sql immutable as $$
  select replace(
           regexp_replace(
             regexp_replace(
               regexp_replace(coalesce(t, ''), '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+', '［メール伏せ字］', 'g'),
               '(^|[^\d+.-])((?:19|20)\d{2})([-.])(0?[1-9]|1[0-2])\3(3[01]|[12]\d|0?[1-9])(?![-.]?\d)',
               '\1' || chr(1) || '\2' || chr(1) || '\3' || chr(1) || '\4' || chr(1) || '\3' || chr(1) || '\5' || chr(1), 'g'),
             '\+?\d[\d\s().-]{8,}\d', '［電話伏せ字］', 'g'),
           chr(1), '');
$$;

-- 戻し方：v12_students.sql の 3.（mask_contacts）をもう一度流す
