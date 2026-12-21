/*
 * EduBlockFirmata - Firmata-compatible firmware for Arduino Uno/Nano/Mega.
 *
 * Written from scratch (bare-metal avr-gcc + avr-libc) from the
 * Firmata protocol facts and the ATmega328P/ATmega2560 datasheets.
 * No StandardFirmata/Arduino core code is copied or bundled.
 *
 * License: MIT (see src/assets/arduino/LICENSE.txt).
 *
 * Board variant is selected at compile time:
 *   -DBOARD_UNO   ATmega328P, 20 pin (0-19)
 *   -DBOARD_NANO  ATmega328P, 22 pin (0-21, A6/A7 analog only)
 *   -DBOARD_MEGA  ATmega2560, 70 pin (0-69)
 * F_CPU must be 16 MHz (see build.sh).
 *
 * Timer allocation:
 *   Timer0  : PWM (Uno/Nano pin 5,6; Mega pin 4,13) fast-PWM prescaler 64.
 *             Its overflow (1.024 ms) is also the millis() source, so PWM
 *             on Timer0 pins does not disturb sampling.
 *   Timer2  : PWM (Uno/Nano pin 3,11; Mega pin 9,10) fast-PWM prescaler 64.
 *   Timer1  : Uno/Nano PWM pin 9,10; Mega PWM pin 11,12. Fast-PWM 8-bit.
 *   Timer3/4: Mega only, PWM pins 2,3,5 and 6,7,8. 8-bit fast PWM.
 *   Servo   : Uno/Nano use Timer1, Mega uses Timer5 (CTC, prescaler 8,
 *             0.5 us tick, 20 ms frame, pulses are sequenced one by one).
 *             While any servo is attached, PWM on the servo-timer pins
 *             (Uno/Nano 9,10; Mega 44,45,46) is unavailable: the duty value
 *             is stored and re-applied when the last servo is detached.
 *             This is the same trade-off as the Arduino Servo library.
 *   Tone is not supported. The watchdog is not enabled.
 */

#include <avr/io.h>
#include <avr/interrupt.h>
#include <avr/pgmspace.h>
#include <avr/wdt.h>
#include <stdint.h>
#include <stdbool.h>

#ifndef F_CPU
#define F_CPU 16000000UL
#endif

#if defined(BOARD_UNO)
#define TOTAL_PINS 20
#define NUM_ANALOG 6
#define ANALOG_PIN_BASE 14
#define I2C_SDA_PIN 18
#define I2C_SCL_PIN 19
#elif defined(BOARD_NANO)
#define TOTAL_PINS 22
#define NUM_ANALOG 8
#define ANALOG_PIN_BASE 14
#define I2C_SDA_PIN 18
#define I2C_SCL_PIN 19
#elif defined(BOARD_MEGA)
#define TOTAL_PINS 70
#define NUM_ANALOG 16
#define ANALOG_PIN_BASE 54
#define I2C_SDA_PIN 20
#define I2C_SCL_PIN 21
#else
#error "Pilih satu varian: -DBOARD_UNO, -DBOARD_NANO, atau -DBOARD_MEGA"
#endif

#define NUM_PORTS ((TOTAL_PINS + 7) / 8)
#define MAX_SERVOS 12
#define MAX_I2C_CONTINUOUS 4
#define SYSEX_MAX 64
#define I2C_MAX_BYTES 32
#define DEFAULT_SAMPLING_MS 19
#define SERVO_DEFAULT_MIN_US 544
#define SERVO_DEFAULT_MAX_US 2400
#define SERVO_FRAME_US 20000U

/* Firmata pin modes. */
enum {
    MODE_INPUT = 0,
    MODE_OUTPUT = 1,
    MODE_ANALOG = 2,
    MODE_PWM = 3,
    MODE_SERVO = 4,
    MODE_I2C = 6,
    MODE_PULLUP = 11
};

/* PWM channel: timer + output compare. */
enum {
    PWM_NONE = -1,
    PWM_T0A, PWM_T0B,
    PWM_T1A, PWM_T1B,
    PWM_T2A, PWM_T2B,
#if defined(BOARD_MEGA)
    PWM_T3A, PWM_T3B, PWM_T3C,
    PWM_T4A, PWM_T4B, PWM_T4C,
    PWM_T5A, PWM_T5B, PWM_T5C
#endif
};

typedef struct {
    uint8_t port;   /* index into the port register tables */
    uint8_t bit;    /* bit within the port, 0xFF when there is no digital pad */
    int8_t analog;  /* ADC channel, -1 when not an analog pin */
    int8_t pwm;     /* PWM channel, PWM_NONE when none */
} pin_info_t;

#if defined(BOARD_MEGA)
/* Port indexes: A=0 B=1 C=2 D=3 E=4 F=5 G=6 H=7 J=8 K=9 L=10 */
static volatile uint8_t *const port_out_reg[] PROGMEM = {
    &PORTA, &PORTB, &PORTC, &PORTD, &PORTE, &PORTF,
    &PORTG, &PORTH, &PORTJ, &PORTK, &PORTL
};
static volatile uint8_t *const port_ddr_reg[] PROGMEM = {
    &DDRA, &DDRB, &DDRC, &DDRD, &DDRE, &DDRF,
    &DDRG, &DDRH, &DDRJ, &DDRK, &DDRL
};
static volatile uint8_t *const port_in_reg[] PROGMEM = {
    &PINA, &PINB, &PINC, &PIND, &PINE, &PINF,
    &PING, &PINH, &PINJ, &PINK, &PINL
};

#define P(port, bit, analog, pwm) { (port), (bit), (analog), (pwm) }
static const pin_info_t pin_table[TOTAL_PINS] PROGMEM = {
    P(4, 0, -1, PWM_NONE), /* 0  PE0 RX0 */
    P(4, 1, -1, PWM_NONE), /* 1  PE1 TX0 */
    P(4, 4, -1, PWM_T3B),  /* 2  PE4 */
    P(4, 5, -1, PWM_T3C),  /* 3  PE5 */
    P(6, 5, -1, PWM_T0B),  /* 4  PG5 */
    P(4, 3, -1, PWM_T3A),  /* 5  PE3 */
    P(7, 3, -1, PWM_T4A),  /* 6  PH3 */
    P(7, 4, -1, PWM_T4B),  /* 7  PH4 */
    P(7, 5, -1, PWM_T4C),  /* 8  PH5 */
    P(7, 6, -1, PWM_T2B),  /* 9  PH6 */
    P(1, 4, -1, PWM_T2A),  /* 10 PB4 */
    P(1, 5, -1, PWM_T1A),  /* 11 PB5 */
    P(1, 6, -1, PWM_T1B),  /* 12 PB6 */
    P(1, 7, -1, PWM_T0A),  /* 13 PB7 */
    P(8, 1, -1, PWM_NONE), /* 14 PJ1 TX3 */
    P(8, 0, -1, PWM_NONE), /* 15 PJ0 RX3 */
    P(7, 1, -1, PWM_NONE), /* 16 PH1 TX2 */
    P(7, 0, -1, PWM_NONE), /* 17 PH0 RX2 */
    P(3, 3, -1, PWM_NONE), /* 18 PD3 TX1 */
    P(3, 2, -1, PWM_NONE), /* 19 PD2 RX1 */
    P(3, 1, -1, PWM_NONE), /* 20 PD1 SDA */
    P(3, 0, -1, PWM_NONE), /* 21 PD0 SCL */
    P(0, 0, -1, PWM_NONE), /* 22 PA0 */
    P(0, 1, -1, PWM_NONE), /* 23 PA1 */
    P(0, 2, -1, PWM_NONE), /* 24 PA2 */
    P(0, 3, -1, PWM_NONE), /* 25 PA3 */
    P(0, 4, -1, PWM_NONE), /* 26 PA4 */
    P(0, 5, -1, PWM_NONE), /* 27 PA5 */
    P(0, 6, -1, PWM_NONE), /* 28 PA6 */
    P(0, 7, -1, PWM_NONE), /* 29 PA7 */
    P(2, 7, -1, PWM_NONE), /* 30 PC7 */
    P(2, 6, -1, PWM_NONE), /* 31 PC6 */
    P(2, 5, -1, PWM_NONE), /* 32 PC5 */
    P(2, 4, -1, PWM_NONE), /* 33 PC4 */
    P(2, 3, -1, PWM_NONE), /* 34 PC3 */
    P(2, 2, -1, PWM_NONE), /* 35 PC2 */
    P(2, 1, -1, PWM_NONE), /* 36 PC1 */
    P(2, 0, -1, PWM_NONE), /* 37 PC0 */
    P(3, 7, -1, PWM_NONE), /* 38 PD7 */
    P(6, 2, -1, PWM_NONE), /* 39 PG2 */
    P(6, 1, -1, PWM_NONE), /* 40 PG1 */
    P(6, 0, -1, PWM_NONE), /* 41 PG0 */
    P(10, 7, -1, PWM_NONE),/* 42 PL7 */
    P(10, 6, -1, PWM_NONE),/* 43 PL6 */
    P(10, 5, -1, PWM_T5C), /* 44 PL5 */
    P(10, 4, -1, PWM_T5B), /* 45 PL4 */
    P(10, 3, -1, PWM_T5A), /* 46 PL3 */
    P(10, 2, -1, PWM_NONE),/* 47 PL2 */
    P(10, 1, -1, PWM_NONE),/* 48 PL1 */
    P(10, 0, -1, PWM_NONE),/* 49 PL0 */
    P(1, 3, -1, PWM_NONE), /* 50 PB3 MISO */
    P(1, 2, -1, PWM_NONE), /* 51 PB2 MOSI */
    P(1, 1, -1, PWM_NONE), /* 52 PB1 SCK */
    P(1, 0, -1, PWM_NONE), /* 53 PB0 SS */
    P(5, 0, 0, PWM_NONE),  /* 54 PF0 A0 */
    P(5, 1, 1, PWM_NONE),  /* 55 PF1 A1 */
    P(5, 2, 2, PWM_NONE),  /* 56 PF2 A2 */
    P(5, 3, 3, PWM_NONE),  /* 57 PF3 A3 */
    P(5, 4, 4, PWM_NONE),  /* 58 PF4 A4 */
    P(5, 5, 5, PWM_NONE),  /* 59 PF5 A5 */
    P(5, 6, 6, PWM_NONE),  /* 60 PF6 A6 */
    P(5, 7, 7, PWM_NONE),  /* 61 PF7 A7 */
    P(9, 0, 8, PWM_NONE),  /* 62 PK0 A8 */
    P(9, 1, 9, PWM_NONE),  /* 63 PK1 A9 */
    P(9, 2, 10, PWM_NONE), /* 64 PK2 A10 */
    P(9, 3, 11, PWM_NONE), /* 65 PK3 A11 */
    P(9, 4, 12, PWM_NONE), /* 66 PK4 A12 */
    P(9, 5, 13, PWM_NONE), /* 67 PK5 A13 */
    P(9, 6, 14, PWM_NONE), /* 68 PK6 A14 */
    P(9, 7, 15, PWM_NONE)  /* 69 PK7 A15 */
};
#else
/* Port indexes: B=0 C=1 D=2 */
static volatile uint8_t *const port_out_reg[] PROGMEM = { &PORTB, &PORTC, &PORTD };
static volatile uint8_t *const port_ddr_reg[] PROGMEM = { &DDRB, &DDRC, &DDRD };
static volatile uint8_t *const port_in_reg[] PROGMEM = { &PINB, &PINC, &PIND };

#define P(port, bit, analog, pwm) { (port), (bit), (analog), (pwm) }
static const pin_info_t pin_table[TOTAL_PINS] PROGMEM = {
    P(2, 0, -1, PWM_NONE), /* 0  PD0 RX */
    P(2, 1, -1, PWM_NONE), /* 1  PD1 TX */
    P(2, 2, -1, PWM_NONE), /* 2  PD2 */
    P(2, 3, -1, PWM_T2B),  /* 3  PD3 */
    P(2, 4, -1, PWM_NONE), /* 4  PD4 */
    P(2, 5, -1, PWM_T0B),  /* 5  PD5 */
    P(2, 6, -1, PWM_T0A),  /* 6  PD6 */
    P(2, 7, -1, PWM_NONE), /* 7  PD7 */
    P(0, 0, -1, PWM_NONE), /* 8  PB0 */
    P(0, 1, -1, PWM_T1A),  /* 9  PB1 */
    P(0, 2, -1, PWM_T1B),  /* 10 PB2 */
    P(0, 3, -1, PWM_T2A),  /* 11 PB3 */
    P(0, 4, -1, PWM_NONE), /* 12 PB4 */
    P(0, 5, -1, PWM_NONE), /* 13 PB5 */
    P(1, 0, 0, PWM_NONE),  /* 14 PC0 A0 */
    P(1, 1, 1, PWM_NONE),  /* 15 PC1 A1 */
    P(1, 2, 2, PWM_NONE),  /* 16 PC2 A2 */
    P(1, 3, 3, PWM_NONE),  /* 17 PC3 A3 */
    P(1, 4, 4, PWM_NONE),  /* 18 PC4 A4 SDA */
    P(1, 5, 5, PWM_NONE),  /* 19 PC5 A5 SCL */
#if defined(BOARD_NANO)
    P(1, 0xFF, 6, PWM_NONE), /* 20 ADC6, analog only */
    P(1, 0xFF, 7, PWM_NONE)  /* 21 ADC7, analog only */
#endif
};
#endif

static pin_info_t pin_info(uint8_t pin)
{
    pin_info_t info;
    info.port = pgm_read_byte(&pin_table[pin].port);
    info.bit = pgm_read_byte(&pin_table[pin].bit);
    info.analog = (int8_t)pgm_read_byte(&pin_table[pin].analog);
    info.pwm = (int8_t)pgm_read_byte(&pin_table[pin].pwm);
    return info;
}

static volatile uint8_t *port_reg(volatile uint8_t *const *table, uint8_t port)
{
    return (volatile uint8_t *)pgm_read_word(&table[port]);
}

static bool pin_has_digital(uint8_t pin)
{
    return pin_info(pin).bit != 0xFF;
}

static void pin_set_level(uint8_t pin, bool high)
{
    pin_info_t info = pin_info(pin);
    if (info.bit == 0xFF) {
        return;
    }
    volatile uint8_t *out = port_reg(port_out_reg, info.port);
    if (high) {
        *out |= (uint8_t)(1u << info.bit);
    } else {
        *out &= (uint8_t)~(1u << info.bit);
    }
}

static bool pin_read_level(uint8_t pin)
{
    pin_info_t info = pin_info(pin);
    if (info.bit == 0xFF) {
        return false;
    }
    volatile uint8_t *in = port_reg(port_in_reg, info.port);
    return (*in & (uint8_t)(1u << info.bit)) != 0;
}

static void pin_set_direction(uint8_t pin, bool output)
{
    pin_info_t info = pin_info(pin);
    if (info.bit == 0xFF) {
        return;
    }
    volatile uint8_t *ddr = port_reg(port_ddr_reg, info.port);
    if (output) {
        *ddr |= (uint8_t)(1u << info.bit);
    } else {
        *ddr &= (uint8_t)~(1u << info.bit);
    }
}

/* ------------------------------------------------------------------ */
/* Global state                                                      */
/* ------------------------------------------------------------------ */

static uint8_t pin_mode_state[TOTAL_PINS];
static uint16_t pin_value_state[TOTAL_PINS];
static uint16_t analog_last[NUM_ANALOG];
static bool analog_reporting[NUM_ANALOG];
static bool digital_reporting[NUM_PORTS];
static uint8_t digital_last[NUM_PORTS];
static uint16_t sampling_interval_ms = DEFAULT_SAMPLING_MS;
static uint32_t last_sample_ms;

typedef struct {
    bool active;
    uint8_t pin;
    uint16_t pulse_us;
    uint16_t min_us;
    uint16_t max_us;
} servo_t;
static servo_t servos[MAX_SERVOS];
static volatile uint8_t servo_active_count;

static bool i2c_enabled;
static uint16_t i2c_delay_us;

typedef struct {
    bool active;
    uint8_t address;
    int16_t reg; /* -1 = no register */
    uint8_t count;
} i2c_continuous_t;
static i2c_continuous_t i2c_continuous[MAX_I2C_CONTINUOUS];

/* ------------------------------------------------------------------ */
/* millis from the Timer0 overflow (1.024 ms per overflow)                 */
/* ------------------------------------------------------------------ */

static volatile uint32_t millis_counter;
static volatile uint16_t millis_fraction_us;

ISR(TIMER0_OVF_vect)
{
    millis_counter++;
    millis_fraction_us = (uint16_t)(millis_fraction_us + 24);
    if (millis_fraction_us >= 1000) {
        millis_fraction_us = (uint16_t)(millis_fraction_us - 1000);
        millis_counter++;
    }
}

static uint32_t millis_now(void)
{
    uint8_t sreg = SREG;
    cli();
    uint32_t now = millis_counter;
    SREG = sreg;
    return now;
}

/* ------------------------------------------------------------------ */
/* UART 57600 8N1, ring buffer RX/TX                                   */
/* UBRR=34 with U2X gives 57142 baud (-0.8%), closer than */
/* normal mode (58823 baud, +2.1%).                                    */
/* ------------------------------------------------------------------ */

#define UART_RING_SIZE 128
#define UART_RING_MASK (UART_RING_SIZE - 1)
static volatile uint8_t uart_rx_buf[UART_RING_SIZE];
static volatile uint8_t uart_rx_head;
static volatile uint8_t uart_rx_tail;
static volatile uint8_t uart_tx_buf[UART_RING_SIZE];
static volatile uint8_t uart_tx_head;
static volatile uint8_t uart_tx_tail;

#if defined(BOARD_MEGA)
ISR(USART0_RX_vect)
#else
ISR(USART_RX_vect)
#endif
{
    uint8_t status = UCSR0A;
    uint8_t data = UDR0;
    if (status & ((1 << FE0) | (1 << DOR0) | (1 << UPE0))) {
        return; /* damaged byte dropped, parser resyncs at the next status byte */
    }
    uint8_t next = (uint8_t)((uart_rx_head + 1) & UART_RING_MASK);
    if (next != uart_rx_tail) {
        uart_rx_buf[uart_rx_head] = data;
        uart_rx_head = next;
    }
    /* Buffer full: byte dropped. Parser resyncs at the next status byte. */
}

#if defined(BOARD_MEGA)
ISR(USART0_UDRE_vect)
#else
ISR(USART_UDRE_vect)
#endif
{
    if (uart_tx_head != uart_tx_tail) {
        UDR0 = uart_tx_buf[uart_tx_head];
        uart_tx_head = (uint8_t)((uart_tx_head + 1) & UART_RING_MASK);
    } else {
        UCSR0B &= (uint8_t)~(1 << UDRIE0);
    }
}

static void uart_putc(uint8_t data)
{
    uint8_t next = (uint8_t)((uart_tx_tail + 1) & UART_RING_MASK);
    while (next == uart_tx_head) {
        /* Wait for the TX ISR to drain the ring. Interrupts stay on,
           so servo and millis are not disturbed. */
    }
    uart_tx_buf[uart_tx_tail] = data;
    uart_tx_tail = next;
    UCSR0B |= (1 << UDRIE0);
}

static bool uart_getc(uint8_t *data)
{
    if (uart_rx_head == uart_rx_tail) {
        return false;
    }
    *data = uart_rx_buf[uart_rx_tail];
    uart_rx_tail = (uint8_t)((uart_rx_tail + 1) & UART_RING_MASK);
    return true;
}

static void uart_init(void)
{
    UBRR0H = 0;
    UBRR0L = 34;
    UCSR0A = (1 << U2X0);
    UCSR0C = (1 << UCSZ01) | (1 << UCSZ00); /* 8N1 */
    UCSR0B = (1 << RXEN0) | (1 << TXEN0) | (1 << RXCIE0);
}

/* ------------------------------------------------------------------ */
/* Timer PWM                                                           */
/* ------------------------------------------------------------------ */

static bool pwm_on_servo_timer(int8_t pwm)
{
#if defined(BOARD_MEGA)
    return pwm == PWM_T5A || pwm == PWM_T5B || pwm == PWM_T5C;
#else
    return pwm == PWM_T1A || pwm == PWM_T1B;
#endif
}

/* Connect/disconnect the output compare and set OCR. Never touches
   the servo timer while a servo is attached; the caller only stores duty. */
static void pwm_apply(uint8_t pin, uint8_t duty)
{
    pin_info_t info = pin_info(pin);
    if (info.pwm == PWM_NONE) {
        return;
    }
    if (servo_active_count > 0 && pwm_on_servo_timer(info.pwm)) {
        pin_set_level(pin, false);
        return;
    }
    bool connect = (duty != 0 && duty != 255);
    switch (info.pwm) {
    case PWM_T0A:
        OCR0A = duty;
        if (connect) { TCCR0A |= (1 << COM0A1); } else { TCCR0A &= (uint8_t)~(1 << COM0A1); }
        break;
    case PWM_T0B:
        OCR0B = duty;
        if (connect) { TCCR0A |= (1 << COM0B1); } else { TCCR0A &= (uint8_t)~(1 << COM0B1); }
        break;
    case PWM_T1A:
        OCR1A = duty;
        if (connect) { TCCR1A |= (1 << COM1A1); } else { TCCR1A &= (uint8_t)~(1 << COM1A1); }
        break;
    case PWM_T1B:
        OCR1B = duty;
        if (connect) { TCCR1A |= (1 << COM1B1); } else { TCCR1A &= (uint8_t)~(1 << COM1B1); }
        break;
    case PWM_T2A:
        OCR2A = duty;
        if (connect) { TCCR2A |= (1 << COM2A1); } else { TCCR2A &= (uint8_t)~(1 << COM2A1); }
        break;
    case PWM_T2B:
        OCR2B = duty;
        if (connect) { TCCR2A |= (1 << COM2B1); } else { TCCR2A &= (uint8_t)~(1 << COM2B1); }
        break;
#if defined(BOARD_MEGA)
    case PWM_T3A:
        OCR3A = duty;
        if (connect) { TCCR3A |= (1 << COM3A1); } else { TCCR3A &= (uint8_t)~(1 << COM3A1); }
        break;
    case PWM_T3B:
        OCR3B = duty;
        if (connect) { TCCR3A |= (1 << COM3B1); } else { TCCR3A &= (uint8_t)~(1 << COM3B1); }
        break;
    case PWM_T3C:
        OCR3C = duty;
        if (connect) { TCCR3A |= (1 << COM3C1); } else { TCCR3A &= (uint8_t)~(1 << COM3C1); }
        break;
    case PWM_T4A:
        OCR4A = duty;
        if (connect) { TCCR4A |= (1 << COM4A1); } else { TCCR4A &= (uint8_t)~(1 << COM4A1); }
        break;
    case PWM_T4B:
        OCR4B = duty;
        if (connect) { TCCR4A |= (1 << COM4B1); } else { TCCR4A &= (uint8_t)~(1 << COM4B1); }
        break;
    case PWM_T4C:
        OCR4C = duty;
        if (connect) { TCCR4A |= (1 << COM4C1); } else { TCCR4A &= (uint8_t)~(1 << COM4C1); }
        break;
    case PWM_T5A:
        OCR5A = duty;
        if (connect) { TCCR5A |= (1 << COM5A1); } else { TCCR5A &= (uint8_t)~(1 << COM5A1); }
        break;
    case PWM_T5B:
        OCR5B = duty;
        if (connect) { TCCR5A |= (1 << COM5B1); } else { TCCR5A &= (uint8_t)~(1 << COM5B1); }
        break;
    case PWM_T5C:
        OCR5C = duty;
        if (connect) { TCCR5A |= (1 << COM5C1); } else { TCCR5A &= (uint8_t)~(1 << COM5C1); }
        break;
#endif
    default:
        break;
    }
    if (!connect) {
        pin_set_level(pin, duty == 255);
    }
}

static void pwm_disconnect(uint8_t pin)
{
    pin_info_t info = pin_info(pin);
    if (info.pwm == PWM_NONE) {
        return;
    }
    if (servo_active_count > 0 && pwm_on_servo_timer(info.pwm)) {
        return; /* timer registers currently belong to the servo */
    }
    switch (info.pwm) {
    case PWM_T0A: TCCR0A &= (uint8_t)~(1 << COM0A1); break;
    case PWM_T0B: TCCR0A &= (uint8_t)~(1 << COM0B1); break;
    case PWM_T1A: TCCR1A &= (uint8_t)~(1 << COM1A1); break;
    case PWM_T1B: TCCR1A &= (uint8_t)~(1 << COM1B1); break;
    case PWM_T2A: TCCR2A &= (uint8_t)~(1 << COM2A1); break;
    case PWM_T2B: TCCR2A &= (uint8_t)~(1 << COM2B1); break;
#if defined(BOARD_MEGA)
    case PWM_T3A: TCCR3A &= (uint8_t)~(1 << COM3A1); break;
    case PWM_T3B: TCCR3A &= (uint8_t)~(1 << COM3B1); break;
    case PWM_T3C: TCCR3A &= (uint8_t)~(1 << COM3C1); break;
    case PWM_T4A: TCCR4A &= (uint8_t)~(1 << COM4A1); break;
    case PWM_T4B: TCCR4A &= (uint8_t)~(1 << COM4B1); break;
    case PWM_T4C: TCCR4A &= (uint8_t)~(1 << COM4C1); break;
    case PWM_T5A: TCCR5A &= (uint8_t)~(1 << COM5A1); break;
    case PWM_T5B: TCCR5A &= (uint8_t)~(1 << COM5B1); break;
    case PWM_T5C: TCCR5A &= (uint8_t)~(1 << COM5C1); break;
#endif
    default: break;
    }
}

/* Return the servo timer to PWM mode and re-apply stored duty values. */
static void servo_timer_restore_pwm(void)
{
#if defined(BOARD_MEGA)
    TIMSK5 &= (uint8_t)~(1 << OCIE5A);
    TCCR5A = (1 << WGM50);
    TCCR5B = (1 << WGM52) | (1 << CS51) | (1 << CS50);
#else
    TIMSK1 &= (uint8_t)~(1 << OCIE1A);
    TCCR1A = (1 << WGM10);
    TCCR1B = (1 << WGM12) | (1 << CS11) | (1 << CS10);
#endif
    for (uint8_t pin = 0; pin < TOTAL_PINS; pin++) {
        if (pin_mode_state[pin] == MODE_PWM &&
            pwm_on_servo_timer(pin_info(pin).pwm)) {
            pwm_apply(pin, (uint8_t)pin_value_state[pin]);
        }
    }
}

static void timers_init(void)
{
    /* Timer0: fast PWM, prescaler 64, overflow for millis. */
    TCCR0A = (1 << WGM01) | (1 << WGM00);
    TCCR0B = (1 << CS01) | (1 << CS00);
    TIMSK0 = (1 << TOIE0);
    /* Timer2: fast PWM, prescaler 64 (CS22). */
    TCCR2A = (1 << WGM21) | (1 << WGM20);
    TCCR2B = (1 << CS22);
    /* Timer1: fast PWM 8-bit, prescaler 64. */
    TCCR1A = (1 << WGM10);
    TCCR1B = (1 << WGM12) | (1 << CS11) | (1 << CS10);
    TIMSK1 = 0;
#if defined(BOARD_MEGA)
    TCCR3A = (1 << WGM30);
    TCCR3B = (1 << WGM32) | (1 << CS31) | (1 << CS30);
    TCCR4A = (1 << WGM40);
    TCCR4B = (1 << WGM42) | (1 << CS41) | (1 << CS40);
    TCCR5A = (1 << WGM50);
    TCCR5B = (1 << WGM52) | (1 << CS51) | (1 << CS50);
    TIMSK5 = 0;
#endif
}

/* ------------------------------------------------------------------ */
/* Servo: pulses sequenced in a 20 ms frame by the compare ISR             */
/* ------------------------------------------------------------------ */

static volatile int8_t servo_isr_current = -1; /* -1 = waiting for the next frame */
static volatile uint16_t servo_isr_elapsed_us;

static int8_t servo_find(uint8_t pin)
{
    for (uint8_t i = 0; i < MAX_SERVOS; i++) {
        if (servos[i].active && servos[i].pin == pin) {
            return (int8_t)i;
        }
    }
    return -1;
}

static void servo_timer_start(void)
{
    for (uint8_t pin = 0; pin < TOTAL_PINS; pin++) {
        if (pin_mode_state[pin] == MODE_PWM &&
            pwm_on_servo_timer(pin_info(pin).pwm)) {
            pin_set_level(pin, false); /* duty stored, output paused */
        }
    }
    servo_isr_current = -1;
    servo_isr_elapsed_us = 0;
#if defined(BOARD_MEGA)
    TCCR5A = 0;
    TCCR5B = (1 << WGM52) | (1 << CS51); /* CTC, prescaler 8 */
    TCNT5 = 0;
    OCR5A = (uint16_t)(SERVO_FRAME_US * 2 - 1);
    TIFR5 = (1 << OCF5A);
    TIMSK5 |= (1 << OCIE5A);
#else
    TCCR1A = 0;
    TCCR1B = (1 << WGM12) | (1 << CS11); /* CTC, prescaler 8 */
    TCNT1 = 0;
    OCR1A = (uint16_t)(SERVO_FRAME_US * 2 - 1);
    TIFR1 = (1 << OCF1A);
    TIMSK1 |= (1 << OCIE1A);
#endif
}

static void servo_set_compare_us(uint16_t us)
{
    if (us < 2) {
        us = 2;
    }
    uint16_t ticks = (uint16_t)((uint32_t)us * 2); /* 0.5 us tick */
#if defined(BOARD_MEGA)
    OCR5A = (uint16_t)(ticks - 1);
#else
    OCR1A = (uint16_t)(ticks - 1);
#endif
}

#if defined(BOARD_MEGA)
ISR(TIMER5_COMPA_vect)
#else
ISR(TIMER1_COMPA_vect)
#endif
{
    if (servo_isr_current >= 0) {
        /* End the pulse in progress (also if it was just detached). */
        pin_set_level(servos[servo_isr_current].pin, false);
        int8_t next = -1;
        for (int8_t i = (int8_t)(servo_isr_current + 1); i < MAX_SERVOS; i++) {
            if (servos[i].active) {
                next = i;
                break;
            }
        }
        if (next >= 0) {
            servo_isr_current = next;
            pin_set_level(servos[next].pin, true);
            servo_isr_elapsed_us = (uint16_t)(servo_isr_elapsed_us + servos[next].pulse_us);
            servo_set_compare_us(servos[next].pulse_us);
        } else {
            servo_isr_current = -1;
            if (servo_isr_elapsed_us < SERVO_FRAME_US) {
                servo_set_compare_us((uint16_t)(SERVO_FRAME_US - servo_isr_elapsed_us));
            } else {
                /* Total pulse time exceeds the frame: frame stretches, refresh drops. */
                servo_set_compare_us(100);
            }
        }
    } else {
        /* Frame start: begin the first active servo. */
        servo_isr_elapsed_us = 0;
        int8_t first = -1;
        for (int8_t i = 0; i < MAX_SERVOS; i++) {
            if (servos[i].active) {
                first = i;
                break;
            }
        }
        if (first >= 0) {
            servo_isr_current = first;
            pin_set_level(servos[first].pin, true);
            servo_isr_elapsed_us = servos[first].pulse_us;
            servo_set_compare_us(servos[first].pulse_us);
        } else {
            servo_set_compare_us(SERVO_FRAME_US);
        }
    }
}

/* Attach a servo. Returns false when slots are full / pin is not digital. */
static bool servo_attach(uint8_t pin, uint16_t min_us, uint16_t max_us)
{
    if (!pin_has_digital(pin) || pin < 2) {
        return false;
    }
    if (min_us == 0) {
        min_us = SERVO_DEFAULT_MIN_US;
    }
    if (max_us == 0) {
        max_us = SERVO_DEFAULT_MAX_US;
    }
    if (max_us <= min_us) {
        min_us = SERVO_DEFAULT_MIN_US;
        max_us = SERVO_DEFAULT_MAX_US;
    }
    int8_t slot = servo_find(pin);
    bool first = (servo_active_count == 0);
    if (slot < 0) {
        for (uint8_t i = 0; i < MAX_SERVOS; i++) {
            if (!servos[i].active) {
                slot = (int8_t)i;
                break;
            }
        }
        if (slot < 0) {
            return false;
        }
        uint8_t sreg = SREG;
        cli();
        servos[slot].pin = pin;
        servos[slot].min_us = min_us;
        servos[slot].max_us = max_us;
        uint16_t mid = 1500;
        if (mid < min_us) { mid = min_us; }
        if (mid > max_us) { mid = max_us; }
        servos[slot].pulse_us = mid;
        servos[slot].active = true;
        servo_active_count++;
        SREG = sreg;
        pin_value_state[pin] = 90;
    } else {
        uint8_t sreg = SREG;
        cli();
        servos[slot].min_us = min_us;
        servos[slot].max_us = max_us;
        if (servos[slot].pulse_us < min_us) { servos[slot].pulse_us = min_us; }
        if (servos[slot].pulse_us > max_us) { servos[slot].pulse_us = max_us; }
        SREG = sreg;
    }
    pin_set_level(pin, false);
    pin_set_direction(pin, true);
    if (first) {
        servo_timer_start();
    }
    return true;
}

static void servo_detach(uint8_t pin)
{
    int8_t slot = servo_find(pin);
    if (slot < 0) {
        return;
    }
    uint8_t sreg = SREG;
    cli();
    servos[slot].active = false;
    if (servo_active_count > 0) {
        servo_active_count--;
    }
    bool last = (servo_active_count == 0);
    SREG = sreg;
    if (last) {
        /* Stop the timer first so no pulse is left hanging. */
#if defined(BOARD_MEGA)
        TIMSK5 &= (uint8_t)~(1 << OCIE5A);
#else
        TIMSK1 &= (uint8_t)~(1 << OCIE1A);
#endif
        pin_set_level(pin, false);
        servo_timer_restore_pwm();
    }
    /* If it is not the last servo and this pin is mid-pulse, the ISR
       turns it off at the scheduled end of the pulse. */
}

static void servo_write(uint8_t pin, uint16_t value)
{
    int8_t slot = servo_find(pin);
    if (slot < 0) {
        return;
    }
    uint16_t min_us = servos[slot].min_us;
    uint16_t max_us = servos[slot].max_us;
    uint16_t pulse;
    if (value <= 180) {
        pulse = (uint16_t)(min_us + ((uint32_t)(max_us - min_us) * value) / 180);
    } else {
        /* Values above 180 are treated as pulse width in microseconds. */
        pulse = value;
        if (pulse < min_us) { pulse = min_us; }
        if (pulse > max_us) { pulse = max_us; }
    }
    uint8_t sreg = SREG;
    cli();
    servos[slot].pulse_us = pulse;
    SREG = sreg;
    pin_value_state[pin] = value;
}

/* ------------------------------------------------------------------ */
/* ADC, AVcc reference, prescaler 128 (125 kHz)                        */
/* ------------------------------------------------------------------ */

static void adc_init(void)
{
    ADMUX = (1 << REFS0);
    ADCSRA = (1 << ADEN) | (1 << ADPS2) | (1 << ADPS1) | (1 << ADPS0);
#if defined(BOARD_MEGA)
    ADCSRB &= (uint8_t)~(1 << MUX5);
#endif
    /* First conversion after ADEN takes longer; discard its result. */
    ADCSRA |= (1 << ADSC);
    while (ADCSRA & (1 << ADSC)) {
    }
    (void)ADC;
}

static uint16_t adc_read(uint8_t channel)
{
#if defined(BOARD_MEGA)
    if (channel >= 8) {
        ADCSRB |= (1 << MUX5);
    } else {
        ADCSRB &= (uint8_t)~(1 << MUX5);
    }
#endif
    ADMUX = (uint8_t)((1 << REFS0) | (channel & 0x07));
    ADCSRA |= (1 << ADSC);
    while (ADCSRA & (1 << ADSC)) {
    }
    return ADC;
}

/* ------------------------------------------------------------------ */
/* I2C master (TWI), 100 kHz, 7-bit addresses                              */
/* ------------------------------------------------------------------ */

static void i2c_enable(void)
{
    if (i2c_enabled) {
        return;
    }
    servo_detach(I2C_SDA_PIN);
    servo_detach(I2C_SCL_PIN);
    /* Weak internal pull-ups; sensor modules usually have their own. */
    pin_set_direction(I2C_SDA_PIN, false);
    pin_set_direction(I2C_SCL_PIN, false);
    pin_set_level(I2C_SDA_PIN, true);
    pin_set_level(I2C_SCL_PIN, true);
    pin_mode_state[I2C_SDA_PIN] = MODE_I2C;
    pin_mode_state[I2C_SCL_PIN] = MODE_I2C;
    TWSR &= (uint8_t)~((1 << TWPS1) | (1 << TWPS0));
    TWBR = 72; /* 16 MHz / (16 + 2*72) = 100 kHz */
    TWCR = (1 << TWEN);
    i2c_enabled = true;
}

static void i2c_disable(void)
{
    TWCR = 0;
    i2c_enabled = false;
    for (uint8_t i = 0; i < MAX_I2C_CONTINUOUS; i++) {
        i2c_continuous[i].active = false;
    }
    pin_set_direction(I2C_SDA_PIN, false);
    pin_set_direction(I2C_SCL_PIN, false);
    pin_set_level(I2C_SDA_PIN, false);
    pin_set_level(I2C_SCL_PIN, false);
    if (pin_mode_state[I2C_SDA_PIN] == MODE_I2C) {
        pin_mode_state[I2C_SDA_PIN] = MODE_INPUT;
    }
    if (pin_mode_state[I2C_SCL_PIN] == MODE_I2C) {
        pin_mode_state[I2C_SCL_PIN] = MODE_INPUT;
    }
}

static bool twi_wait(void)
{
    uint32_t start = millis_now();
    while (!(TWCR & (1 << TWINT))) {
        if ((uint32_t)(millis_now() - start) > 100) {
            return false; /* bus stuck / clock stretching for too long */
        }
    }
    return true;
}

static uint8_t twi_status(void)
{
    return (uint8_t)(TWSR & 0xF8);
}

static bool twi_start(void)
{
    TWCR = (1 << TWINT) | (1 << TWSTA) | (1 << TWEN);
    if (!twi_wait()) {
        return false;
    }
    uint8_t status = twi_status();
    return status == 0x08 || status == 0x10; /* START / repeated START */
}

static void twi_stop(void)
{
    TWCR = (1 << TWINT) | (1 << TWEN) | (1 << TWSTO);
    uint32_t start = millis_now();
    while (TWCR & (1 << TWSTO)) {
        if ((uint32_t)(millis_now() - start) > 100) {
            break;
        }
    }
}

static bool twi_send(uint8_t data, uint8_t expect_status)
{
    TWDR = data;
    TWCR = (1 << TWINT) | (1 << TWEN);
    if (!twi_wait()) {
        return false;
    }
    return twi_status() == expect_status;
}

static void i2c_delay_apply(void)
{
    uint16_t us = i2c_delay_us;
    if (us > 10000) {
        us = 10000; /* honest limit: configured delay is capped at 10 ms */
    }
    while (us >= 100) {
        /* ~100 us at 16 MHz; enough for an inter-transaction gap. */
        for (volatile uint16_t i = 0; i < 400; i++) {
        }
        us = (uint16_t)(us - 100);
    }
    while (us > 0) {
        for (volatile uint8_t i = 0; i < 4; i++) {
        }
        us--;
    }
}

static bool i2c_write_bytes(uint8_t address, const uint8_t *data, uint8_t length)
{
    if (!twi_start()) {
        twi_stop();
        return false;
    }
    if (!twi_send((uint8_t)(address << 1), 0x18)) { /* SLA+W ACK */
        twi_stop();
        return false;
    }
    for (uint8_t i = 0; i < length; i++) {
        if (!twi_send(data[i], 0x28)) { /* data ACK */
            twi_stop();
            return false;
        }
    }
    twi_stop();
    return true;
}

/* Read count bytes; returns how many bytes were actually read. */
static uint8_t i2c_read_bytes(uint8_t address, int16_t reg, bool restart,
                              uint8_t *data, uint8_t count)
{
    if (reg >= 0) {
        if (!twi_start()) {
            twi_stop();
            return 0;
        }
        if (!twi_send((uint8_t)(address << 1), 0x18)) {
            twi_stop();
            return 0;
        }
        if (reg > 255) {
            if (!twi_send((uint8_t)(reg >> 8), 0x28)) {
                twi_stop();
                return 0;
            }
        }
        if (!twi_send((uint8_t)(reg & 0xFF), 0x28)) {
            twi_stop();
            return 0;
        }
        if (!restart) {
            twi_stop();
            i2c_delay_apply();
        }
    }
    if (!twi_start()) {
        twi_stop();
        return 0;
    }
    if (!twi_send((uint8_t)((address << 1) | 1), 0x40)) { /* SLA+R ACK */
        twi_stop();
        return 0;
    }
    uint8_t read = 0;
    for (uint8_t i = 0; i < count; i++) {
        bool ack = (i + 1 < count);
        TWCR = (uint8_t)((1 << TWINT) | (1 << TWEN) | (ack ? (1 << TWEA) : 0));
        if (!twi_wait()) {
            break;
        }
        uint8_t status = twi_status();
        if (status != 0x50 && status != 0x58) {
            break;
        }
        data[read++] = TWDR;
    }
    twi_stop();
    return read;
}

static void i2c_send_reply(uint8_t address, int16_t reg,
                           const uint8_t *data, uint8_t length)
{
    uart_putc(0xF0);
    uart_putc(0x77);
    uart_putc((uint8_t)(address & 0x7F));
    uart_putc(reg >= 0 ? (uint8_t)(reg & 0xFF) : 0);
    for (uint8_t i = 0; i < length; i++) {
        uart_putc((uint8_t)(data[i] & 0x7F));
        uart_putc((uint8_t)(data[i] >> 7));
    }
    uart_putc(0xF7);
}

/* ------------------------------------------------------------------ */
/* Outgoing reports                                                      */
/* ------------------------------------------------------------------ */

static void send_version(void)
{
    uart_putc(0xF9);
    uart_putc(2);
    uart_putc(5);
}

static void send_firmware(void)
{
    static const char name[] = "EduBlockFirmata";
    uart_putc(0xF0);
    uart_putc(0x79);
    uart_putc(1); /* firmware major version */
    uart_putc(0); /* firmware minor version */
    for (uint8_t i = 0; name[i] != '\0'; i++) {
        uart_putc((uint8_t)(name[i] & 0x7F));
        uart_putc((uint8_t)((uint8_t)name[i] >> 7));
    }
    uart_putc(0xF7);
}

static void send_capability(void)
{
    uart_putc(0xF0);
    uart_putc(0x6C);
    for (uint8_t pin = 0; pin < TOTAL_PINS; pin++) {
        pin_info_t info = pin_info(pin);
        if (pin < 2) {
            /* UART pins: capability is reported, the host does not offer them
               and the firmware refuses to change their mode. */
            uart_putc(MODE_INPUT); uart_putc(1);
            uart_putc(MODE_OUTPUT); uart_putc(1);
        } else if (info.bit == 0xFF) {
            /* Nano A6/A7: analog only. */
            uart_putc(MODE_ANALOG); uart_putc(10);
        } else {
            uart_putc(MODE_INPUT); uart_putc(1);
            uart_putc(MODE_OUTPUT); uart_putc(1);
            if (info.analog >= 0) {
                uart_putc(MODE_ANALOG); uart_putc(10);
            }
            if (info.pwm != PWM_NONE) {
                uart_putc(MODE_PWM); uart_putc(8);
            }
            uart_putc(MODE_SERVO); uart_putc(14);
            if (pin == I2C_SDA_PIN || pin == I2C_SCL_PIN) {
                uart_putc(MODE_I2C); uart_putc(1);
            }
            uart_putc(MODE_PULLUP); uart_putc(1);
        }
        uart_putc(0x7F);
    }
    uart_putc(0xF7);
}

static void send_analog_mapping(void)
{
    uart_putc(0xF0);
    uart_putc(0x6A);
    for (uint8_t pin = 0; pin < TOTAL_PINS; pin++) {
        int8_t channel = pin_info(pin).analog;
        uart_putc(channel >= 0 ? (uint8_t)channel : 0x7F);
    }
    uart_putc(0xF7);
}

static void send_pin_state(uint8_t pin)
{
    uint8_t mode = pin_mode_state[pin];
    uint16_t state;
    switch (mode) {
    case MODE_PWM:
    case MODE_SERVO:
        state = pin_value_state[pin];
        break;
    case MODE_ANALOG: {
        int8_t channel = pin_info(pin).analog;
        state = channel >= 0 ? analog_last[channel] : 0;
        break;
    }
    case MODE_I2C:
        state = 0;
        break;
    default:
        state = pin_read_level(pin) ? 1 : 0;
        break;
    }
    uart_putc(0xF0);
    uart_putc(0x6E);
    uart_putc(pin);
    uart_putc(mode);
    uart_putc((uint8_t)(state & 0x7F));
    if (state >= 0x80) {
        uart_putc((uint8_t)((state >> 7) & 0x7F));
    }
    if (state >= 0x4000) {
        uart_putc((uint8_t)((state >> 14) & 0x7F));
    }
    uart_putc(0xF7);
}

static uint8_t digital_port_value(uint8_t port)
{
    uint8_t value = 0;
    for (uint8_t bit = 0; bit < 8; bit++) {
        uint8_t pin = (uint8_t)(port * 8 + bit);
        if (pin >= TOTAL_PINS || pin < 2) {
            continue; /* UART pins are excluded from digital reports */
        }
        uint8_t mode = pin_mode_state[pin];
        if ((mode == MODE_INPUT || mode == MODE_PULLUP) && pin_read_level(pin)) {
            value |= (uint8_t)(1u << bit);
        }
    }
    return value;
}

static void send_digital_port(uint8_t port)
{
    uint8_t value = digital_port_value(port);
    digital_last[port] = value;
    uart_putc((uint8_t)(0x90 | port));
    uart_putc((uint8_t)(value & 0x7F));
    uart_putc((uint8_t)(value >> 7));
}

static void send_analog_report(uint8_t channel)
{
    uint16_t value = adc_read(channel);
    analog_last[channel] = value;
    uart_putc((uint8_t)(0xE0 | channel));
    uart_putc((uint8_t)(value & 0x7F));
    uart_putc((uint8_t)(value >> 7));
}

/* ------------------------------------------------------------------ */
/* Pin mode and value changes                                        */
/* ------------------------------------------------------------------ */

static bool mode_supported(uint8_t pin, uint8_t mode)
{
    pin_info_t info = pin_info(pin);
    switch (mode) {
    case MODE_INPUT:
    case MODE_OUTPUT:
    case MODE_PULLUP:
    case MODE_SERVO:
        return info.bit != 0xFF;
    case MODE_ANALOG:
        return info.analog >= 0;
    case MODE_PWM:
        return info.pwm != PWM_NONE;
    case MODE_I2C:
        return pin == I2C_SDA_PIN || pin == I2C_SCL_PIN;
    default:
        return false;
    }
}

static void set_pin_mode(uint8_t pin, uint8_t mode)
{
    if (pin >= TOTAL_PINS || pin < 2) {
        return; /* pins 0/1 belong to the UART */
    }
    if (!mode_supported(pin, mode)) {
        return;
    }
    uint8_t previous = pin_mode_state[pin];
    if (previous == MODE_SERVO && mode != MODE_SERVO) {
        servo_detach(pin);
    }
    if (previous == MODE_PWM && mode != MODE_PWM) {
        pwm_disconnect(pin);
    }
    if (previous == MODE_I2C && mode != MODE_I2C) {
        i2c_disable();
    }

    switch (mode) {
    case MODE_INPUT:
        pin_set_level(pin, false);
        pin_set_direction(pin, false);
        break;
    case MODE_PULLUP:
        pin_set_direction(pin, false);
        pin_set_level(pin, true);
        break;
    case MODE_OUTPUT:
        if (previous != MODE_OUTPUT) {
            pin_value_state[pin] = 0;
            pin_set_level(pin, false);
        }
        pin_set_direction(pin, true);
        break;
    case MODE_ANALOG:
        pin_set_level(pin, false);
        pin_set_direction(pin, false);
        break;
    case MODE_PWM:
        if (previous != MODE_PWM) {
            pin_value_state[pin] = 0;
        }
        pin_set_direction(pin, true);
        pwm_apply(pin, (uint8_t)pin_value_state[pin]);
        break;
    case MODE_SERVO: {
        int8_t slot = servo_find(pin);
        uint16_t min_us = slot >= 0 ? servos[slot].min_us : 0;
        uint16_t max_us = slot >= 0 ? servos[slot].max_us : 0;
        if (!servo_attach(pin, min_us, max_us)) {
            return; /* slots full: previous mode is kept */
        }
        break;
    }
    case MODE_I2C:
        i2c_enable(); /* configures both I2C pins at once */
        return;
    default:
        return;
    }
    pin_mode_state[pin] = mode;
}

static void digital_write_pin(uint8_t pin, bool high)
{
    if (pin >= TOTAL_PINS || pin < 2) {
        return;
    }
    uint8_t mode = pin_mode_state[pin];
    if (mode == MODE_OUTPUT) {
        pin_set_level(pin, high);
        pin_value_state[pin] = high ? 1 : 0;
    } else if (mode == MODE_INPUT || mode == MODE_PULLUP) {
        /* Firmata convention: writing 1 to an input pin enables its pull-up. */
        set_pin_mode(pin, high ? MODE_PULLUP : MODE_INPUT);
    }
}

static void analog_write_pin(uint8_t pin, uint16_t value)
{
    if (pin >= TOTAL_PINS || pin < 2) {
        return;
    }
    if (pin_mode_state[pin] == MODE_SERVO) {
        servo_write(pin, value);
        return;
    }
    if (pin_info(pin).pwm != PWM_NONE) {
        if (pin_mode_state[pin] != MODE_PWM) {
            set_pin_mode(pin, MODE_PWM);
        }
        uint8_t duty = value > 255 ? 255 : (uint8_t)value;
        pin_value_state[pin] = duty;
        pwm_apply(pin, duty);
    }
    /* Not a PWM or servo pin: ignore safely. */
}

/* ------------------------------------------------------------------ */
/* State reset (system reset 0xFF and program start)                  */
/* ------------------------------------------------------------------ */

static void reset_state(void)
{
    for (uint8_t i = 0; i < MAX_SERVOS; i++) {
        if (servos[i].active) {
            pin_set_level(servos[i].pin, false);
        }
        servos[i].active = false;
    }
    servo_active_count = 0;
    servo_timer_restore_pwm();
    if (i2c_enabled) {
        i2c_disable();
    }
    i2c_delay_us = 0;
    for (uint8_t pin = 0; pin < TOTAL_PINS; pin++) {
        pin_value_state[pin] = 0;
        if (pin < 2) {
            pin_mode_state[pin] = MODE_INPUT; /* UART pads are not touched */
            continue;
        }
        pwm_disconnect(pin);
        if (pin_has_digital(pin)) {
            pin_set_level(pin, false);
            pin_set_direction(pin, false);
            pin_mode_state[pin] = MODE_INPUT;
        } else {
            pin_mode_state[pin] = MODE_ANALOG; /* Nano A6/A7 */
        }
    }
    for (uint8_t i = 0; i < NUM_ANALOG; i++) {
        analog_reporting[i] = false;
        analog_last[i] = 0;
    }
    for (uint8_t i = 0; i < NUM_PORTS; i++) {
        digital_reporting[i] = false;
        digital_last[i] = 0;
    }
    sampling_interval_ms = DEFAULT_SAMPLING_MS;
    last_sample_ms = millis_now();
}

/* ------------------------------------------------------------------ */
/* Sysex handling                                                    */
/* ------------------------------------------------------------------ */

static uint16_t decode_pair(const uint8_t *data)
{
    return (uint16_t)(data[0] | ((uint16_t)data[1] << 7));
}

static void handle_i2c_request(const uint8_t *buf, uint8_t length)
{
    /* buf: 0x76, address, control, data pairs... */
    if (length < 3) {
        return;
    }
    uint8_t address = (uint8_t)(buf[1] & 0x7F);
    uint8_t control = buf[2];
    if (control & 0x20) {
        return; /* 10-bit addressing is not supported */
    }
    uint8_t rw_mode = (uint8_t)((control >> 3) & 0x03);
    bool restart = (control & 0x40) != 0;
    uint8_t pairs = (uint8_t)((length - 3) / 2);

    if (!i2c_enabled) {
        i2c_enable();
    }

    if (rw_mode == 0) {
        /* Write: each pair is one data byte. */
        uint8_t data[I2C_MAX_BYTES];
        uint8_t count = pairs > I2C_MAX_BYTES ? I2C_MAX_BYTES : pairs;
        for (uint8_t i = 0; i < count; i++) {
            data[i] = (uint8_t)decode_pair(&buf[3 + i * 2]);
        }
        (void)i2c_write_bytes(address, data, count);
    } else if (rw_mode == 1 || rw_mode == 2) {
        /* Read once / read continuously.
           One pair = byte count; two pairs = register + count. */
        if (pairs < 1) {
            return;
        }
        int16_t reg = -1;
        uint16_t count;
        if (pairs >= 2) {
            reg = (int16_t)decode_pair(&buf[3]);
            count = decode_pair(&buf[5]);
        } else {
            count = decode_pair(&buf[3]);
        }
        if (count == 0) {
            return;
        }
        if (count > I2C_MAX_BYTES) {
            count = I2C_MAX_BYTES;
        }
        if (rw_mode == 1) {
            uint8_t data[I2C_MAX_BYTES];
            uint8_t read = i2c_read_bytes(address, reg, restart, data, (uint8_t)count);
            /* A reply is always sent (possibly empty) so the host never hangs. */
            i2c_send_reply(address, reg, data, read);
        } else {
            /* Store/replace the continuous entry for the same address+register. */
            int8_t slot = -1;
            for (uint8_t i = 0; i < MAX_I2C_CONTINUOUS; i++) {
                if (i2c_continuous[i].active &&
                    i2c_continuous[i].address == address &&
                    i2c_continuous[i].reg == reg) {
                    slot = (int8_t)i;
                    break;
                }
                if (!i2c_continuous[i].active && slot < 0) {
                    slot = (int8_t)i;
                }
            }
            if (slot >= 0) {
                i2c_continuous[slot].active = true;
                i2c_continuous[slot].address = address;
                i2c_continuous[slot].reg = reg;
                i2c_continuous[slot].count = (uint8_t)count;
            }
            /* Slots full: continuous request ignored, read-once still works. */
        }
    } else {
        /* Stop reading: the first pair (if any) is the register. */
        int16_t reg = pairs >= 1 ? (int16_t)decode_pair(&buf[3]) : -1;
        for (uint8_t i = 0; i < MAX_I2C_CONTINUOUS; i++) {
            if (i2c_continuous[i].active &&
                i2c_continuous[i].address == address &&
                (reg < 0 || i2c_continuous[i].reg == reg)) {
                i2c_continuous[i].active = false;
            }
        }
    }
}

static void handle_sysex(const uint8_t *buf, uint8_t length)
{
    if (length < 1) {
        return;
    }
    switch (buf[0]) {
    case 0x79: /* firmware query */
        send_firmware();
        break;
    case 0x6B: /* capability query */
        send_capability();
        break;
    case 0x69: /* analog mapping query */
        send_analog_mapping();
        break;
    case 0x6D: /* pin state query */
        if (length >= 2 && buf[1] < TOTAL_PINS) {
            send_pin_state(buf[1]);
        }
        break;
    case 0x6F: /* extended analog write */
        if (length >= 4) {
            uint16_t value = decode_pair(&buf[2]);
            if (length >= 5) {
                value = (uint16_t)(value | (uint16_t)((uint32_t)buf[4] << 14));
            }
            analog_write_pin(buf[1], value);
        }
        break;
    case 0x70: /* servo config */
        if (length >= 6 && buf[1] >= 2 && buf[1] < TOTAL_PINS &&
            pin_has_digital(buf[1])) {
            uint8_t pin = buf[1];
            if (pin_mode_state[pin] == MODE_PWM) {
                pwm_disconnect(pin);
            }
            if (pin_mode_state[pin] == MODE_I2C) {
                i2c_disable();
            }
            if (servo_attach(pin, decode_pair(&buf[2]), decode_pair(&buf[4]))) {
                pin_mode_state[pin] = MODE_SERVO;
            }
        }
        break;
    case 0x71: /* string from host: accepted and safely ignored */
        break;
    case 0x76: /* I2C request */
        handle_i2c_request(buf, length);
        break;
    case 0x78: /* I2C config */
        if (length >= 3) {
            i2c_delay_us = decode_pair(&buf[1]);
        }
        i2c_enable();
        break;
    case 0x7A: /* sampling interval */
        if (length >= 3) {
            uint16_t interval = decode_pair(&buf[1]);
            sampling_interval_ms = interval == 0 ? 1 : interval;
        }
        break;
    default:
        break; /* unknown messages are ignored */
    }
}

/* ------------------------------------------------------------------ */
/* Status-byte parser with resync                                    */
/* ------------------------------------------------------------------ */

static uint8_t parser_command;
static uint8_t parser_data[2];
static uint8_t parser_expected;
static uint8_t parser_received;
static bool parser_in_sysex;
static bool parser_sysex_overflow;
static uint8_t sysex_buf[SYSEX_MAX];
static uint8_t sysex_length;

static void handle_short_message(uint8_t command, const uint8_t *data)
{
    if (command >= 0x90 && command <= 0x9F) {
        /* Digital port write. */
        uint8_t port = (uint8_t)(command & 0x0F);
        uint8_t value = (uint8_t)(data[0] | (data[1] << 7));
        for (uint8_t bit = 0; bit < 8; bit++) {
            uint8_t pin = (uint8_t)(port * 8 + bit);
            if (pin < TOTAL_PINS && pin >= 2 &&
                pin_mode_state[pin] == MODE_OUTPUT) {
                bool high = (value & (uint8_t)(1u << bit)) != 0;
                pin_set_level(pin, high);
                pin_value_state[pin] = high ? 1 : 0;
            }
        }
    } else if (command >= 0xC0 && command <= 0xCF) {
        /* Analog reporting per channel. */
        uint8_t channel = (uint8_t)(command & 0x0F);
        if (channel < NUM_ANALOG) {
            bool enable = data[0] != 0;
            analog_reporting[channel] = enable;
            if (enable) {
                uint8_t pin = (uint8_t)(ANALOG_PIN_BASE + channel);
                if (pin_mode_state[pin] != MODE_I2C) {
                    set_pin_mode(pin, MODE_ANALOG);
                }
                if (pin_mode_state[pin] == MODE_ANALOG) {
                    send_analog_report(channel);
                }
            }
        }
    } else if (command >= 0xD0 && command <= 0xDF) {
        /* Digital reporting per port. */
        uint8_t port = (uint8_t)(command & 0x0F);
        if (port < NUM_PORTS) {
            digital_reporting[port] = data[0] != 0;
            if (digital_reporting[port]) {
                send_digital_port(port);
            }
        }
    } else if (command >= 0xE0 && command <= 0xEF) {
        /* Analog write for pins 0-15. */
        analog_write_pin((uint8_t)(command & 0x0F), decode_pair(data));
    } else if (command == 0xF4) {
        set_pin_mode(data[0], data[1]);
    } else if (command == 0xF5) {
        digital_write_pin(data[0], data[1] != 0);
    }
}

static void parser_feed(uint8_t byte)
{
    if (parser_in_sysex) {
        if (byte == 0xF7) {
            parser_in_sysex = false;
            if (!parser_sysex_overflow) {
                handle_sysex(sysex_buf, sysex_length);
            }
            sysex_length = 0;
            parser_sysex_overflow = false;
            return;
        }
        if (byte < 0x80) {
            if (sysex_length < SYSEX_MAX) {
                sysex_buf[sysex_length++] = byte;
            } else {
                parser_sysex_overflow = true;
            }
            return;
        }
        /* Status byte inside sysex: abort the sysex, process this status. */
        parser_in_sysex = false;
        sysex_length = 0;
        parser_sysex_overflow = false;
    }

    if (byte >= 0x80) {
        parser_received = 0;
        parser_expected = 0;
        parser_command = byte;
        if (byte == 0xF0) {
            parser_in_sysex = true;
            sysex_length = 0;
            parser_sysex_overflow = false;
        } else if (byte == 0xF9) {
            send_version();
        } else if (byte == 0xFF) {
            reset_state();
            send_version();
            send_firmware();
        } else if ((byte >= 0x90 && byte <= 0x9F) ||
                   (byte >= 0xE0 && byte <= 0xEF) ||
                   byte == 0xF4 || byte == 0xF5) {
            parser_expected = 2;
        } else if ((byte >= 0xC0 && byte <= 0xCF) ||
                   (byte >= 0xD0 && byte <= 0xDF)) {
            parser_expected = 1;
        }
        /* Other status bytes are unknown: following data bytes are ignored
           until the next status byte (resync). */
        return;
    }

    if (parser_expected > 0 && parser_received < parser_expected) {
        parser_data[parser_received++] = byte;
        if (parser_received == parser_expected) {
            handle_short_message(parser_command, parser_data);
            parser_expected = 0;
            parser_received = 0;
        }
    }
    /* Data byte with no command: ignored. */
}

/* ------------------------------------------------------------------ */
/* Main program                                                       */
/* ------------------------------------------------------------------ */

int main(void)
{
    wdt_disable(); /* watchdog is not used; disable it if the bootloader left it on */
    timers_init();
    uart_init();
    adc_init();
    sei();
    reset_state();
    send_version();
    send_firmware();

    for (;;) {
        uint8_t byte;
        while (uart_getc(&byte)) {
            parser_feed(byte);
        }

        for (uint8_t port = 0; port < NUM_PORTS; port++) {
            if (digital_reporting[port] &&
                digital_port_value(port) != digital_last[port]) {
                send_digital_port(port);
            }
        }

        uint32_t now = millis_now();
        if ((uint32_t)(now - last_sample_ms) >= sampling_interval_ms) {
            last_sample_ms = now;
            for (uint8_t channel = 0; channel < NUM_ANALOG; channel++) {
                if (!analog_reporting[channel]) {
                    continue;
                }
                uint8_t pin = (uint8_t)(ANALOG_PIN_BASE + channel);
                if (pin_mode_state[pin] == MODE_ANALOG) {
                    send_analog_report(channel);
                }
            }
            if (i2c_enabled) {
                for (uint8_t i = 0; i < MAX_I2C_CONTINUOUS; i++) {
                    if (!i2c_continuous[i].active) {
                        continue;
                    }
                    uint8_t data[I2C_MAX_BYTES];
                    uint8_t read = i2c_read_bytes(i2c_continuous[i].address,
                                                  i2c_continuous[i].reg, false,
                                                  data, i2c_continuous[i].count);
                    i2c_send_reply(i2c_continuous[i].address,
                                   i2c_continuous[i].reg, data, read);
                }
            }
        }
    }
}
