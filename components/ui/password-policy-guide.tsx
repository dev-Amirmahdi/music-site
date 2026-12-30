import { passwordRuleFailures, type PasswordPolicy } from '@/lib/auth';
import { persianDigits } from '@/lib/api';

export function PasswordPolicyGuide({
  password,
  policy,
}: {
  password: string;
  policy: PasswordPolicy;
}) {
  const failures = passwordRuleFailures(password, policy);
  const rules = [
    {
      label: `بین ${persianDigits(policy.minimumLength)} تا ${persianDigits(policy.maximumLength)} کاراکتر`,
      met: password.length >= policy.minimumLength && password.length <= policy.maximumLength,
    },
    ...[
      { required: policy.requireUppercase, label: 'حرف بزرگ انگلیسی' },
      { required: policy.requireLowercase, label: 'حرف کوچک انگلیسی' },
      { required: policy.requireDigit, label: 'عدد' },
      { required: policy.requireNonAlphanumeric, label: 'نماد' },
    ]
      .filter((rule) => rule.required)
      .map((rule) => ({
        label: rule.label,
        met: !failures.includes(rule.label),
      })),
  ];
  return (
    <div className="auth-flow__policy" aria-label="شرایط رمز عبور">
      <div className="auth-flow__policy-heading">
        <strong>شرایط رمز عبور</strong>
        <span role="status">
          {persianDigits(rules.filter((rule) => rule.met).length)} از {persianDigits(rules.length)}
        </span>
      </div>
      <ul aria-label="شرایط لازم برای رمز عبور">
        {rules.map((rule) => (
          <li
            key={rule.label}
            data-met={rule.met}
            aria-label={`${rule.label}، ${rule.met ? 'برقرار است' : 'هنوز برقرار نیست'}`}
          >
            <i
              className={`fa-solid fa-${rule.met ? 'circle-check' : 'triangle-exclamation'}`}
              aria-hidden="true"
            />
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
