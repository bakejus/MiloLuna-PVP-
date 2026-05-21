const { validatePassword } = require('../src/utils/password');

describe('validatePassword', () => {

    test('returns true for valid password', () => {
        expect(validatePassword('Abc123')).toBe(true);
        expect(validatePassword('A1b2C3')).toBe(true);
    });

    test('returns false when too short', () => {
        expect(validatePassword('A1b2')).toBe(false);
    });

    test('returns false when missing uppercase', () => {
        expect(validatePassword('abc123')).toBe(false);
    });

    test('returns false when missing number', () => {
        expect(validatePassword('Abcdef')).toBe(false);
    });

    test('boundary: exactly 6 chars is valid', () => {
        expect(validatePassword('Xyz9Ab')).toBe(true);
    });

});
