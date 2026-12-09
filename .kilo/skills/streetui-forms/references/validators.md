# Validators Reference

## Built-in validators

All built-in validators return `SyncValidator<string>` (or accept a custom message):

### required

Fails when the trimmed value is empty.

```typescript
import { required } from 'streetui';

const validate = required();                           // default message
const validate = required('This field is required');   // custom message

validate('');       // → 'This field is required'
validate('  ');     // → 'This field is required'
validate('Alice');   // → undefined (valid)
```

### email

Fails when the value is non-empty and not a plausible email address. Uses a pragmatic regex (not full RFC 5322):

```typescript
import { email } from 'streetui';

const validate = email();                                   // default message
const validate = email('Enter a valid email address');       // custom

validate('');           // → undefined (empty is valid, use required first)
validate('alice');       // → 'Enter a valid email address'
validate('alice@example.com');  // → undefined
```

### minLength(n)

Fails when value is shorter than `n`:

```typescript
import { minLength } from 'streetui';

const validate = minLength(8);

validate('short');      // → 'Must be at least 8 characters'
validate('longEnough'); // → undefined
```

### maxLength(n)

Fails when value is longer than `n`:

```typescript
import { maxLength } from 'streetui';

const validate = maxLength(140);

validate('a'.repeat(150));  // → 'Must be at most 140 characters'
validate('tweet');           // → undefined
```

### pattern(regex, message?)

Fails when value is non-empty and does not match the regex:

```typescript
import { pattern } from 'streetui';

const validatePhone = pattern(/^\+?[1-9]\d{1,14}$/, 'Enter a valid phone number');

validatePhone('123');              // → 'Enter a valid phone number'
validatePhone('+14155551234');     // → undefined
```

## Composing validators

Validators are ordered — first error wins:

```typescript
const validators = {
  email: [required('Email is required'), email('Enter a valid email')],
  password: [
    required('Password is required'),
    minLength(8, 'At least 8 characters'),
    maxLength(128, 'At most 128 characters'),
  ],
};
```

Use `required` **first** — if it fails, subsequent validators don't run (first error wins, avoiding confusing multiple-error displays).

## Custom validators

Any function `(value: V) => string | undefined` is a valid validator:

```typescript
// Synchronous custom validator
const equalsConfirm = (value: string, confirm: string) =>
  value === confirm ? undefined : 'Values do not match';

// Async custom validator
const checkUsernameAvailable = async (value: string) => {
  const response = await fetch(`/api/check-username?username=${encodeURIComponent(value)}`);
  const { available } = await response.json();
  return available ? undefined : 'Username is already taken';
};
```

## Validator type

```typescript
type SyncValidator<V = string> = (value: V) => string | undefined;
type AsyncValidator<V = string> = (value: V) => Promise<string | undefined>;
type Validator<V = string> = SyncValidator<V> | AsyncValidator<V>;
```

## Validator execution order

1. All sync validators run in order
2. First sync error wins (returned immediately)
3. If all sync validators pass, async validators run
4. First async error wins (via `field.asyncError`)
5. If no errors: field is valid

## Non-string field validators

Built-in validators are string-only. For non-string fields:

```typescript
// boolean field
const agreedToTerms: SyncValidator<boolean> = (value) =>
  value ? undefined : 'You must agree to the terms';

// number field
const positiveAge: SyncValidator<number> = (value) =>
  value > 0 ? undefined : 'Age must be positive';
```

## runValidators() — manual synchronous validation

```typescript
import { runValidators } from 'streetui/forms';

const validators = [required(), email(), minLength(5)];
const error = runValidators('alice@example.com', validators);
// → undefined (all pass)
```

This function runs only sync validators and returns the first error or undefined. Async validators must be handled by the form model (triggered via `field.triggerAsync()`).