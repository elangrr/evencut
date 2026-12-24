//! What is stored and for how long.
//!
//! Every write also extends the entry to the longest lifetime the network allows.

use soroban_sdk::{contracttype, Address, Env, IntoVal, TryFromVal, Val};

use crate::{
    error::Error,
    types::{Lien, Offer, Payment, Pledge, State},
};

#[contracttype]
#[derive(Clone)]
enum Key {
    Config,
    Books,
    Offer,
    Lien,
    Owed(Address),
    Pledge(Address),
    Payment(u32),
}

/// Fixed when the account is opened.
#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub founder: Address,
    pub partner: Address,
    pub token: Address,
    pub answer_window: u64,
}

/// The state and the money buckets.
#[contracttype]
#[derive(Clone)]
pub struct Books {
    pub state: State,
    pub cash: i128,
    pub locked: i128,
    pub pledged: i128,
    pub owed: i128,
    pub payment_count: u32,
    pub owner: Option<Address>,
}

pub fn create(env: &Env, config: &Config, books: &Books) {
    env.storage().instance().set(&Key::Config, config);
    save_books(env, books);
}

pub fn load(env: &Env) -> Result<(Config, Books), Error> {
    let instance = env.storage().instance();
    // Both are written by the constructor, so a missing one cannot happen in practice.
    let config = instance.get(&Key::Config).ok_or(Error::WrongState)?;
    let books = instance.get(&Key::Books).ok_or(Error::WrongState)?;
    Ok((config, books))
}

pub fn save_books(env: &Env, books: &Books) {
    let max = env.storage().max_ttl();
    env.storage().instance().set(&Key::Books, books);
    env.storage().instance().extend_ttl(max, max);
}

pub fn offer(env: &Env) -> Option<Offer> {
    env.storage().instance().get(&Key::Offer)
}

pub fn set_offer(env: &Env, offer: &Offer) {
    env.storage().instance().set(&Key::Offer, offer);
}

pub fn lien(env: &Env) -> Option<Lien> {
    env.storage().instance().get(&Key::Lien)
}

pub fn set_lien(env: &Env, lien: &Lien) {
    env.storage().instance().set(&Key::Lien, lien);
}

pub fn owed(env: &Env, who: &Address) -> i128 {
    get(env, &Key::Owed(who.clone())).unwrap_or(0)
}

pub fn set_owed(env: &Env, who: &Address, amount: i128) {
    put(env, &Key::Owed(who.clone()), &amount);
}

pub fn clear_owed(env: &Env, who: &Address) {
    env.storage().persistent().remove(&Key::Owed(who.clone()));
}

pub fn pledge(env: &Env, backer: &Address) -> Option<Pledge> {
    get(env, &Key::Pledge(backer.clone()))
}

pub fn set_pledge(env: &Env, backer: &Address, pledge: &Pledge) {
    put(env, &Key::Pledge(backer.clone()), pledge);
}

pub fn clear_pledge(env: &Env, backer: &Address) {
    let key = Key::Pledge(backer.clone());
    env.storage().persistent().remove(&key);
}

pub fn payment(env: &Env, id: u32) -> Option<Payment> {
    get(env, &Key::Payment(id))
}

pub fn set_payment(env: &Env, id: u32, payment: &Payment) {
    put(env, &Key::Payment(id), payment);
}

pub fn clear_payment(env: &Env, id: u32) {
    env.storage().persistent().remove(&Key::Payment(id));
}

fn get<T: TryFromVal<Env, Val>>(env: &Env, key: &Key) -> Option<T> {
    env.storage().persistent().get(key)
}

fn put<T: IntoVal<Env, Val>>(env: &Env, key: &Key, value: &T) {
    let max = env.storage().max_ttl();
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(key, max, max);
}
