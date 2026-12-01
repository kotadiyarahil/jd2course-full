import crypto from 'crypto';

const usersById = new Map();
const usersByEmail = new Map();

export const users = {
  create({ email, name, role, orgName, passwordHash }) {
    const id = crypto.randomBytes(8).toString('hex');
    const user = {
      id,
      email: email.toLowerCase(),
      name,
      role,
      orgName,
      passwordHash,
      paidAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    usersById.set(id, user);
    usersByEmail.set(user.email, user);
    return user;
  },
  byEmail(email) {
    return usersByEmail.get(String(email).toLowerCase()) || null;
  },
  byId(id) {
    return usersById.get(id) || null;
  },
  markPaid(id) {
    const u = usersById.get(id);
    if (u) u.paidAt = new Date().toISOString();
    return u;
  }
};
